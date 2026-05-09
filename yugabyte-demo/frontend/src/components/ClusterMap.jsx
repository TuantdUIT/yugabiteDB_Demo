const TABLET_COLORS = [
  "#3FB950", "#BC8CFF", "#F0883E", "#58A6FF",
  "#F85149", "#39D2A8", "#D29922", "#FF7B72",
  "#A371F7", "#79C0FF", "#FFA657", "#56D364",
];

function formatBytes(b) {
  if (b >= 1024 * 1024 * 1024) return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (b >= 1024 * 1024)        return `${(b / 1024 / 1024).toFixed(2)} MB`;
  if (b >= 1024)               return `${(b / 1024).toFixed(1)} KB`;
  return `${b} B`;
}

function formatRows(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

export function ClusterMap({ nodes, tablets, totalRows = 0, splitThreshold = 2 * 1024 * 1024 }) {
  const liveNodes = nodes.length
    ? nodes
    : Array.from({ length: 3 }, (_, i) => ({
        host: `yb-node${i + 1}`,
        leader_tablets: 0,
        sst_bytes: 0,
        node_state: "ALIVE",
      }));

  const totalLeaders = liveNodes.reduce((s, n) => s + (n.leader_tablets ?? n.tablets ?? 0), 0);
  const totalSst     = liveNodes.reduce((s, n) => s + (n.sst_bytes ?? 0), 0);
  const rowsPerTablet = totalLeaders > 0 ? Math.round(totalRows / totalLeaders) : 0;

  // Phân ID toàn cục (T1, T2, ...) tuần tự theo thứ tự node
  let globalId = 0;
  const nodesWithTablets = liveNodes.map((n) => {
    const count = n.leader_tablets ?? n.tablets ?? 0;
    const nodeSst = n.sst_bytes ?? 0;
    // SST size trung bình mỗi tablet trên node này (ước lượng tốt nhất nếu không
    // query per-tablet — các tablet trên cùng node coi như cỡ tương đương)
    const avgBytesPerTablet = count > 0 ? Math.round(nodeSst / count) : 0;
    const tabletList = Array.from({ length: count }, () => ({
      id:    ++globalId,
      bytes: avgBytesPerTablet,
      rows:  rowsPerTablet,
      color: TABLET_COLORS[(globalId - 1) % TABLET_COLORS.length],
    }));
    return { ...n, tabletList, nodeSst, avgBytesPerTablet };
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="pane-header">
        <span style={{ color: "var(--teal)" }}>⬡</span>
        <span className="pane-title">Cluster Nodes</span>
        <span className="pane-badge">
          {liveNodes.length} nodes · {tablets} tablets · {formatBytes(totalSst)} · split @ {formatBytes(splitThreshold)}
        </span>
      </div>

      <div className="node-grid">
        {nodesWithTablets.map((n, i) => {
          const isOffline = n.node_state === "DEAD";
          const isLeader  = !!n.is_leader;
          return (
            <div key={n.host} className={`node-card ${isLeader ? "leader" : ""} ${isOffline ? "offline" : ""}`}>
              <div className="node-name">
                {isOffline ? "✖ " : isLeader ? "★ " : "○ "}
                {n.host ?? `Node ${i + 1}`}
              </div>

              <div className="tablet-list">
                {n.tabletList.length === 0 && (
                  <div className="tablet-empty">— chưa có tablet —</div>
                )}
                {n.tabletList.map((t) => {
                  const pct = Math.min(100, Math.round((t.bytes / splitThreshold) * 100));
                  const overThreshold = t.bytes > splitThreshold;
                  return (
                    <div key={t.id} className={`tablet-bar ${overThreshold ? "splitting" : ""}`} style={{ borderLeftColor: t.color }}>
                      <div className="tablet-label">
                        T{t.id} — {formatBytes(t.bytes)} <span className="tablet-rows">({formatRows(t.rows)} rows)</span>
                      </div>
                      <div className="tablet-fill-bg">
                        <div className="tablet-fill" style={{ width: `${pct}%`, background: t.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="node-footer">
                {formatBytes(n.nodeSst)} · {n.tabletList.length} tablets
                {n.avgBytesPerTablet > 0 && (
                  <> · avg {formatBytes(n.avgBytesPerTablet)}/tablet</>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
