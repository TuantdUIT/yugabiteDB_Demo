# YugabyteDB Scale-Out Demo

Dashboard trực quan để mô phỏng và quan sát scale-out của YugabyteDB theo thời gian thực.

## Yêu cầu hệ thống

- Docker Desktop ≥ 24  (≥ 8 GB RAM cho cluster)
- Node.js ≥ 20
- npm ≥ 10

## Khởi động nhanh

```bash
# 1. Clone và vào thư mục
git clone <repo> && cd yugabyte-demo

# 2. Khởi động cluster YugabyteDB + backend + frontend
docker compose -f docker/docker-compose.yml up -d

# 3. Chờ cluster sẵn sàng (~60 giây), rồi mở
open http://localhost:3000   # Dashboard demo
open http://localhost:15433  # YugabyteDB native UI
```

## Phát triển local (không dùng Docker)

```bash
# Terminal 1 – YugabyteDB node 1
yugabyted start --base_dir=/tmp/ybd1

# Terminal 2 – YugabyteDB node 2
yugabyted start --base_dir=/tmp/ybd2 --join=127.0.0.1

# Terminal 3 – YugabyteDB node 3
yugabyted start --base_dir=/tmp/ybd3 --join=127.0.0.1

# Terminal 4 – Backend
cd backend && npm install && npm run dev

# Terminal 5 – Frontend
cd frontend && npm install && npm run dev
```

## Thêm node thứ 4 (demo scale-out)

```bash
# Local
yugabyted start --base_dir=/tmp/ybd4 --join=127.0.0.1

# Docker
docker compose -f docker/docker-compose.yml up yb-node4 -d
```

## Cấu trúc dự án

```
yugabyte-demo/
├── docker/
│   └── docker-compose.yml     # Cluster 3 node + backend + frontend
├── backend/
│   ├── index.js               # Express server + SSE stream
│   ├── db.js                  # PostgreSQL connection pool
│   └── routes/
│       ├── cluster.js         # GET nodes, tablets / POST add-node
│       ├── load.js            # POST insert, DELETE reset
│       └── metrics.js         # GET throughput snapshot
├── frontend/
│   └── src/
│       ├── App.jsx            # Layout chính
│       ├── index.css          # Dark terminal theme
│       ├── components/
│       │   ├── ClusterMap.jsx   # Hiển thị node cards
│       │   ├── MetricsChart.jsx # Biểu đồ TPS + tablets
│       │   ├── ControlPanel.jsx # Điều khiển demo
│       │   └── EventLog.jsx     # Log sự kiện
│       └── hooks/
│           ├── useStream.js   # SSE từ backend
│           └── useMetrics.js  # Lưu lịch sử TPS
└── scripts/
    └── init.sql               # Schema khởi tạo
```

## Luồng demo

1. Bấm **Tạo bảng** → khởi tạo schema
2. Bấm **Chèn dữ liệu** → quan sát số tablets tăng (tablet splitting)
3. Bấm **Thêm node** → quan sát rebalancing, tải giảm đều
4. Tắt 1 container → quan sát Raft tự phục hồi
