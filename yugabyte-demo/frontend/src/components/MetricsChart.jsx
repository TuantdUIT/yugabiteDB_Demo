import { useEffect, useRef } from "react";

export function MetricsChart({ history }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || history.length < 2) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width  = canvas.offsetWidth;
    const H = canvas.height = canvas.offsetHeight;

    ctx.clearRect(0, 0, W, H);

    const PAD = { t: 16, r: 12, b: 28, l: 44 };
    const innerW = W - PAD.l - PAD.r;
    const innerH = H - PAD.t - PAD.b;

    // grid lines
    ctx.strokeStyle = "#21262D";
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1].forEach(f => {
      const y = PAD.t + innerH * (1 - f);
      ctx.beginPath(); ctx.moveTo(PAD.l, y); ctx.lineTo(PAD.l + innerW, y);
      ctx.stroke();
    });

    const maxTPS     = Math.max(...history.map(h => h.tps), 1);
    const maxTablets = Math.max(...history.map(h => h.tablets), 1);

    const drawLine = (key, max, color, dashed) => {
      const pts = history.map((h, i) => ({
        x: PAD.l + (i / (history.length - 1)) * innerW,
        y: PAD.t + innerH * (1 - (h[key] / max)),
      }));

      if (dashed) ctx.setLineDash([4, 4]);
      else        ctx.setLineDash([]);

      // fill gradient
      const grad = ctx.createLinearGradient(0, PAD.t, 0, PAD.t + innerH);
      grad.addColorStop(0, color + "44");
      grad.addColorStop(1, color + "00");
      ctx.beginPath();
      ctx.moveTo(pts[0].x, PAD.t + innerH);
      pts.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts.at(-1).x, PAD.t + innerH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // line
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo : ctx.lineTo).call(ctx, p.x, p.y));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    };

    drawLine("tps",     maxTPS,     "#39D2A8", false);
    drawLine("tablets", maxTablets, "#58A6FF", true);

    // y-axis labels
    ctx.fillStyle = "#8B949E";
    ctx.font = "10px 'JetBrains Mono', monospace";
    [0, 0.5, 1].forEach(f => {
      const y = PAD.t + innerH * (1 - f);
      ctx.fillText(Math.round(maxTPS * f).toLocaleString(), 2, y + 3);
    });

    // legend
    const legends = [
      { label: "TPS",     color: "#39D2A8", dash: false },
      { label: "Tablets", color: "#58A6FF", dash: true  },
    ];
    legends.forEach(({ label, color, dash }, i) => {
      const x = PAD.l + 10 + i * 90;
      const y = PAD.t + 10;
      ctx.setLineDash(dash ? [4,4] : []);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#8B949E"; ctx.font = "10px monospace";
      ctx.fillText(label, x + 24, y + 3);
    });
  }, [history]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="pane-header">
        <span style={{ color: "var(--blue)" }}>▲</span>
        <span className="pane-title">Throughput</span>
        <span className="pane-badge">
          {history.at(-1)?.tps?.toLocaleString() ?? 0} TPS
        </span>
      </div>
      <div className="chart-wrap">
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%" }} />
      </div>
    </div>
  );
}
