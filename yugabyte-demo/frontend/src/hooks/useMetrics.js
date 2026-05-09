import { useState, useEffect } from "react";

const MAX_HISTORY = 60; // 60 data points = 2 phút

export function useMetrics(stream) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!stream.data) return;
    const { tps, tablets, ts } = stream.data;
    setHistory(prev => [
      ...prev.slice(-MAX_HISTORY + 1),
      { tps: tps ?? 0, tablets: tablets ?? 0, ts },
    ]);
  }, [stream.data]);

  return { history };
}
