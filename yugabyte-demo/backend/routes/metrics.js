import { Router } from "express";
import { pool } from "../db.js";

export const metricsRouter = Router();

// GET /api/metrics/snapshot
metricsRouter.get("/snapshot", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      host,
      reads_per_sec  AS reads,
      writes_per_sec AS writes,
      active_tablets AS tablets
    FROM yb_node_metrics
  `);
  res.json(rows);
});

// GET /api/metrics/table-size
metricsRouter.get("/table-size", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      relname                        AS table_name,
      pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
      pg_total_relation_size(relid)  AS bytes
    FROM pg_catalog.pg_statio_user_tables
    WHERE relname = 'device_events'
  `);
  res.json(rows[0] ?? { table_name: "device_events", bytes: 0 });
});
