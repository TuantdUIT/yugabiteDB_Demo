-- Chạy file này một lần sau khi cluster khởi động
-- psql -h localhost -p 5433 -U yugabyte -f scripts/init.sql

-- Bảng chính demo scale-out
CREATE TABLE IF NOT EXISTS device_events (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id   UUID        NOT NULL,
  event_type  TEXT        NOT NULL,
  payload     JSONB,
  created_at  TIMESTAMPTZ DEFAULT now()
) SPLIT INTO 3 TABLETS;

-- Index phụ để demo secondary index overhead
CREATE INDEX IF NOT EXISTS idx_device_events_device_id
  ON device_events (device_id)
  SPLIT INTO 3 TABLETS;

-- View tiện xem phân bố tablets
CREATE OR REPLACE VIEW tablet_distribution AS
SELECT
  s.host,
  count(t.tablet_id) AS tablet_count
FROM yb_servers() s
LEFT JOIN yb_local_tablets t ON t.leader LIKE '%' || split_part(s.host, '.', 1) || '%'
GROUP BY s.host
ORDER BY s.host;
