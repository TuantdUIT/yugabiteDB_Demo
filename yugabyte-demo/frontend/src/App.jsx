import { useState, useEffect, useCallback } from "react";
import { ClusterMap }    from "./components/ClusterMap";
import { MetricsChart }  from "./components/MetricsChart";
import { ControlPanel }  from "./components/ControlPanel";
import { EventLog }      from "./components/EventLog";
import { useStream }     from "./hooks/useStream";
import { useMetrics }    from "./hooks/useMetrics";
import "./index.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export default function App() {
  const stream  = useStream(`${API}/api/stream`);
  const metrics = useMetrics(stream);
  const [logs, setLogs] = useState([]);

  const log = useCallback((msg, type = "info") => {
    setLogs(prev => [
      { id: Date.now(), msg, type, ts: new Date().toLocaleTimeString() },
      ...prev.slice(0, 49),
    ]);
  }, []);

  // ── Actions ────────────────────────────────
  const initTable = async () => {
    log("Tạo bảng device_events...", "action");
    const r = await fetch(`${API}/api/load/init`, { method: "POST" });
    const d = await r.json();
    if (d.ok) log(d.message ?? "Bảng đã sẵn sàng", "success");
    else      log(`Lỗi tạo bảng: ${d.error ?? "unknown"}`, "error");
  };

  const insertLoad = async (rows) => {
    log(`Chèn ${rows.toLocaleString()} dòng...`, "action");
    const r = await fetch(`${API}/api/load/insert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const d = await r.json();
    if (d.ok) log(`Đã chèn ${Number(d.inserted ?? 0).toLocaleString()} dòng thành công`, "success");
    else      log(`Lỗi chèn dữ liệu: ${d.error ?? "unknown"} (đã chèn được ${Number(d.inserted ?? 0).toLocaleString()} dòng)`, "error");
  };

  const addNode = async () => {
    log("Đang khởi động yb-node4...", "action");
    const r = await fetch(`${API}/api/cluster/add-node`, { method: "POST" });
    const d = await r.json();
    if (d.ok) {
      log(d.message, "success");
      if (d.command) log(`$ ${d.command}`, "command");
      log("Theo dõi ClusterMap — node4 sẽ xuất hiện sau ~30-60s", "info");
    } else {
      log(`Lỗi thêm node: ${d.error ?? "unknown"}`, "error");
      if (d.command) log(`$ ${d.command}`, "command");
    }
  };

  const reset = async () => {
    log("Reset toàn bộ dữ liệu...", "warn");
    await fetch(`${API}/api/load/reset`, { method: "DELETE" });
    log("Đã xoá bảng device_events", "success");
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="logo">
          <span className="logo-icon">⬡</span>
          <span className="logo-text">YugabyteDB</span>
          <span className="logo-sub">Scale-Out Demo</span>
        </div>
        <div className="live-indicator">
          <span className={`dot ${stream.connected ? "alive" : "dead"}`}/>
          {stream.connected ? "LIVE" : "DISCONNECTED"}
        </div>
      </header>

      <main className="grid-main">
        <section className="pane pane-cluster">
          <ClusterMap
            nodes={stream.data?.nodes ?? []}
            tablets={stream.data?.tablets ?? 0}
            totalRows={stream.data?.total_rows ?? 0}
            splitThreshold={stream.data?.split_threshold}
          />
        </section>

        <section className="pane pane-metrics">
          <MetricsChart history={metrics.history} />
        </section>

        <section className="pane pane-control">
          <ControlPanel
            onInit={initTable}
            onInsert={insertLoad}
            onAddNode={addNode}
            onReset={reset}
          />
        </section>

        <section className="pane pane-log">
          <EventLog logs={logs} />
        </section>
      </main>
    </div>
  );
}
