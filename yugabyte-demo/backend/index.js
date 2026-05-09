import express from "express";
import cors from "cors";
import http from "http";
import { pool } from "./db.js";
import { clusterRouter } from "./routes/cluster.js";
import { loadRouter } from "./routes/load.js";
import { metricsRouter } from "./routes/metrics.js";

const MASTER_HOST = process.env.MASTER_HOST ?? "yb-node1";
const MASTER_PORT = Number(process.env.MASTER_PORT ?? 7000);
const SPLIT_THRESHOLD_BYTES = Number(process.env.SPLIT_THRESHOLD_BYTES ?? 2 * 1024 * 1024);

function httpGetJson(path, timeout = 1500) {
  return new Promise((resolve) => {
    const req = http.get(
      { host: MASTER_HOST, port: MASTER_PORT, path, timeout },
      (r) => {
        let body = "";
        r.on("data", (c) => (body += c));
        r.on("end", () => {
          try { resolve(JSON.parse(body)); } catch { resolve(null); }
        });
      }
    );
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
  });
}

async function fetchMasterTservers() {
  const raw = await httpGetJson("/api/v1/tablet-servers");
  if (!raw) return null;
  const firstMaster = Object.values(raw)[0] ?? {};
  return Object.entries(firstMaster).map(([hostPort, m]) => ({
    host:           hostPort.split(":")[0],
    node_state:     m.status,
    reads:          Number(m.read_ops_per_sec ?? 0),
    writes:         Number(m.write_ops_per_sec ?? 0),
    tablets:        Number(m.user_tablets_total ?? 0),
    leader_tablets: Number(m.user_tablets_leaders ?? 0),
    sst_bytes:      Number(m.total_sst_file_size_bytes ?? m.total_sst_file_size ?? 0),
    uptime:         Number(m.uptime_seconds ?? 0),
    ram_mb:         Math.round((m.ram_used_bytes ?? 0) / 1024 / 1024),
  }));
}

async function fetchMasterLeaderHost() {
  const raw = await httpGetJson("/api/v1/masters");
  if (!raw?.masters) return null;
  const leader = raw.masters.find((m) => m.role === "LEADER");
  return leader?.registration?.private_rpc_addresses?.[0]?.host ?? null;
}

const app = express();
app.use(cors());
app.use(express.json());

// ── Routes ────────────────────────────────────
app.use("/api/cluster", clusterRouter);   // thông tin nodes, tablets
app.use("/api/load",    loadRouter);      // chèn dữ liệu mô phỏng
app.use("/api/metrics", metricsRouter);   // throughput, latency real-time

// ── Health ────────────────────────────────────
app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", db: "connected" });
  } catch (e) {
    res.status(503).json({ status: "error", message: e.message });
  }
});

// ── SSE – stream metrics liên tục ra frontend ─
app.get("/api/stream", (req, res) => {
  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");

  let lastCount = null;
  let lastTs    = Date.now();
  let closed    = false;
  let inflight  = false;

  const safeQuery = async (sql, params) => {
    if (closed) return null;
    try { return (await pool.query(sql, params)).rows; }
    catch (e) { console.warn("SSE query failed:", e.message); return null; }
  };

  const send = async () => {
    if (closed || inflight) return;   // skip nếu kỳ trước chưa xong
    inflight = true;
    try {
      const [masterNodes, leaderHost] = await Promise.all([
        fetchMasterTservers(),
        fetchMasterLeaderHost(),
      ]);

      // Chỉ query SQL nếu master API fail → tiết kiệm pg pool
      const sqlNodes = masterNodes ? null : await safeQuery(`SELECT * FROM yb_servers()`);

      // Chỉ query row count từ SQL — số tablets thật lấy từ master API
      // (yb_table_properties bị cache trong plan layer, không refresh khi split)
      const stats = await safeQuery(`SELECT count(*)::bigint AS rows FROM device_events`);

      if (closed) return;

      const nodes = (masterNodes ?? (sqlNodes ?? []).map((n) => ({
        host: n.host, node_state: "ALIVE", reads: 0, writes: 0, tablets: 0,
      })))
        .map((n) => ({ ...n, is_leader: leaderHost ? n.host === leaderHost : false }))
        .sort((a, b) => {
          // Tách "yb-node12" -> ["yb-node", 12]; sort theo phần số → thứ tự tự nhiên
          const numA = parseInt(String(a.host).match(/\d+$/)?.[0] ?? "0", 10);
          const numB = parseInt(String(b.host).match(/\d+$/)?.[0] ?? "0", 10);
          return numA - numB || String(a.host).localeCompare(String(b.host));
        });

      let tps = nodes.reduce((s, n) => s + (n.reads ?? 0) + (n.writes ?? 0), 0);
      if (stats) {
        const now   = Date.now();
        const count = Number(stats[0].rows ?? 0);
        if (lastCount !== null && now > lastTs) {
          const measured = Math.round((count - lastCount) * 1000 / (now - lastTs));
          if (measured > tps) tps = measured;
        }
        lastCount = count;
        lastTs    = now;
      }

      // Tổng tablets = sum leaders cross-nodes (1 leader / tablet → con số chính xác real-time)
      const totalTablets = nodes.reduce((s, n) => s + (n.leader_tablets ?? 0), 0);

      res.write(`data: ${JSON.stringify({
        nodes,
        tablets:          totalTablets,
        total_rows:       stats ? Number(stats[0].rows ?? 0) : 0,
        split_threshold:  SPLIT_THRESHOLD_BYTES,
        tps:              Math.round(tps),
        ts:               Date.now(),
      })}\n\n`);
    } finally {
      inflight = false;
    }
  };

  send();
  const interval = setInterval(send, 2000);
  req.on("close", () => { closed = true; clearInterval(interval); });
});

const PORT = process.env.PORT ?? 4000;
app.listen(PORT, () => console.log(`Backend running on :${PORT}`));
