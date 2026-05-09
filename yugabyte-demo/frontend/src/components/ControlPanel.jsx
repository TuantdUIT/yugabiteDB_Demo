import { useState } from "react";

export function ControlPanel({ onInit, onInsert, onAddNode, onReset }) {
  const [rows, setRows]       = useState(50_000);
  const [loading, setLoading] = useState("");

  const run = async (label, fn) => {
    setLoading(label);
    try { await fn(); } finally { setLoading(""); }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="pane-header">
        <span style={{ color: "var(--amber)" }}>◈</span>
        <span className="pane-title">Control Panel</span>
        {loading && <span className="pane-badge" style={{ color: "var(--amber)" }}>⟳ {loading}</span>}
      </div>

      <div className="control-body">

        {/* Step 1 */}
        <div>
          <div className="control-label">① Khởi tạo schema</div>
          <div className="control-row">
            <button className="btn btn-ghost"
              disabled={!!loading}
              onClick={() => run("init", onInit)}>
              Tạo bảng device_events
            </button>
          </div>
        </div>

        {/* Step 2 */}
        <div>
          <div className="control-label">② Chèn dữ liệu — quan sát tablet splitting</div>
          <div className="slider-wrap" style={{ marginBottom: 8 }}>
            <input type="range" min={10000} max={500000} step={10000}
              value={rows}
              onChange={e => setRows(Number(e.target.value))} />
            <span className="slider-val">{(rows / 1000).toFixed(0)}K rows</span>
          </div>
          <div className="control-row">
            <button className="btn btn-primary"
              disabled={!!loading}
              onClick={() => run("inserting", () => onInsert(rows))}>
              Chèn {(rows / 1000).toFixed(0)}K dòng
            </button>
            <button className="btn btn-blue"
              disabled={!!loading}
              onClick={() => run("inserting 10×", () => onInsert(rows * 10))}>
              × 10 (stress test)
            </button>
          </div>
        </div>

        {/* Step 3 */}
        <div>
          <div className="control-label">③ Scale out — thêm node mới vào cluster</div>
          <div className="control-row">
            <button className="btn btn-amber"
              disabled={!!loading}
              onClick={() => run("adding node", onAddNode)}>
              + Thêm node mới
            </button>
          </div>
        </div>

        {/* Reset */}
        <div style={{ marginTop: "auto", paddingTop: 8, borderTop: "1px solid var(--border-dim)" }}>
          <button className="btn btn-red"
            disabled={!!loading}
            onClick={() => run("reset", onReset)}>
            Reset tất cả
          </button>
        </div>
      </div>
    </div>
  );
}
