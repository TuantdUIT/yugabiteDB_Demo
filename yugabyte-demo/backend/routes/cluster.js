import { Router } from "express";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { pool } from "../db.js";

const execAsync = promisify(exec);

export const clusterRouter = Router();

// GET /api/cluster/nodes
clusterRouter.get("/nodes", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      host,
      port,
      pg_size_pretty(total_disk_size_bytes) AS disk_used,
      reads_per_sec,
      writes_per_sec,
      active_tablets,
      node_state
    FROM yb_servers()
    JOIN yb_node_metrics USING (host)
  `);
  res.json(rows);
});

// GET /api/cluster/tablets
clusterRouter.get("/tablets", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      tablet_id,
      table_name,
      partition_key_start,
      partition_key_end,
      leader
    FROM yb_local_tablets
    LIMIT 100
  `);
  res.json(rows);
});

// POST /api/cluster/add-node
//
// ⚠️ SECURITY: route này exec `docker compose up yb-node4 -d` qua Docker socket
// được mount vào container (xem volumes của service backend trong docker-compose.yml).
// Tương đương cho backend quyền root trên host — chỉ chấp nhận trong demo local.
clusterRouter.post("/add-node", async (_req, res) => {
  const composeFile = process.env.COMPOSE_FILE ?? "/app/compose.yml";
  const cmd = `docker compose -f ${composeFile} up yb-node4 -d`;
  try {
    const { stdout, stderr } = await execAsync(cmd, { timeout: 30_000 });
    res.json({
      ok: true,
      message: "yb-node4 đã được khởi động (đang join cluster, ~30-60s)",
      command: cmd,
      output: (stdout + stderr).trim().slice(0, 500),
    });
  } catch (e) {
    res.status(500).json({
      ok: false,
      error: e.message,
      command: cmd,
    });
  }
});
