import { useState, useEffect, useRef } from "react";

export function useStream(url) {
  const [data, setData]           = useState(null);
  const [connected, setConnected] = useState(false);
  const esRef = useRef(null);

  useEffect(() => {
    const es = new EventSource(url);
    esRef.current = es;

    es.onopen    = () => setConnected(true);
    es.onerror   = () => setConnected(false);
    es.onmessage = (e) => {
      try { setData(JSON.parse(e.data)); } catch (_) {}
    };

    return () => { es.close(); setConnected(false); };
  }, [url]);

  return { data, connected };
}
