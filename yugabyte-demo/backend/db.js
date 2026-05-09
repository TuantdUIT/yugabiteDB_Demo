import pg from "pg";
const { Pool } = pg;

export const pool = new Pool({
  host:     process.env.DB_HOST ?? "localhost",
  port:     Number(process.env.DB_PORT ?? 5433),
  user:     process.env.DB_USER ?? "yugabyte",
  password: process.env.DB_PASS ?? "yugabyte",
  database: process.env.DB_NAME ?? "yugabyte",
  max: 10,               // connection pool size — nhỏ để tránh hog hết slot
  idleTimeoutMillis: 10_000,   // free idle connection sau 10s
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (err) => {
  console.error("Unexpected DB pool error:", err.message);
});
