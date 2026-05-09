export function EventLog({ logs }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="pane-header">
        <span style={{ color: "var(--purple)" }}>▸</span>
        <span className="pane-title">Event Log</span>
        <span className="pane-badge">{logs.length} entries</span>
      </div>
      <div className="log-list">
        {logs.length === 0 && (
          <span style={{ color: "var(--txt-2)", fontSize: 11 }}>Chưa có sự kiện...</span>
        )}
        {logs.map(l => (
          <div key={l.id} className={`log-entry ${l.type}`}>
            <span className="log-ts">{l.ts}</span>
            <span className="log-msg">{l.type === "command" ? "$ " : ""}{l.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
