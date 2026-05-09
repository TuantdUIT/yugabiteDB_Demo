import { Router } from "express";
import { pool } from "../db.js";
import { randomUUID } from "crypto";

export const loadRouter = Router();

// POST /api/load/init  – tạo bảng demo
loadRouter.post("/init", async (_req, res) => {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS device_events (
        id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
        device_id   UUID        NOT NULL,
        event_type  TEXT        NOT NULL,
        payload     JSONB,
        created_at  TIMESTAMPTZ DEFAULT now()
      ) SPLIT INTO 3 TABLETS
    `);
    res.json({ ok: true, message: "Table device_events ready" });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/load/insert  – chèn N dòng
loadRouter.post("/insert", async (req, res) => {
  const { rows = 10_000 } = req.body;
  const BATCH = 500;
  let inserted = 0;

  try {
    while (inserted < rows) {
      const size  = Math.min(BATCH, rows - inserted);
      const vals  = [];
      const params = [];
      for (let i = 0; i < size; i++) {
        const base = i * 3;
        vals.push(`($${base+1}, $${base+2}, $${base+3})`);
        params.push(
          randomUUID(),
          ["connect","disconnect","heartbeat","alert"][i % 4],
          JSON.stringify({ signal: Math.random() * 100 | 0, ts: Date.now() })
        );
      }
      await pool.query(
        `INSERT INTO device_events (device_id, event_type, payload) VALUES ${vals.join(",")}`,
        params
      );
      inserted += size;
    }
    res.json({ ok: true, inserted });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message, inserted });
  }
});

// DELETE /api/load/reset
loadRouter.delete("/reset", async (_req, res) => {
  try {
    await pool.query("DROP TABLE IF EXISTS device_events");
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
