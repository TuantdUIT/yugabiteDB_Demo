# Hành trình fix `yb-node1`: từ exited → unhealthy → healthy

Tài liệu này ghi lại 3 lỗi liên tiếp của service `yb-node1` trong [docker-compose.yml](docker-compose.yml) và cách sửa từng lỗi. Đọc xong bạn sẽ hiểu vì sao mỗi thay đổi là cần thiết.

---

## Bối cảnh

Service `yb-node1` là node bootstrap của cluster YugabyteDB 3-node. Nó phải khởi tạo Universe metadata, bầu YB-Master leader đầu tiên, và mở UI ở port 15433. Hai node còn lại (`yb-node2`, `yb-node3`) đợi node1 báo healthy mới được start (`depends_on: condition: service_healthy`).

---

## Trạng thái 1 — `exited (1)`: YAML fold sai

### Code GỐC (lỗi)

```yaml
command: >
  bash -c "
    bin/yugabyted start
      --base_dir=/home/yugabyte/yb_data
      --listen=yb-node1
      --tserver_flags=ysql_max_connections=100
      --ui=true
    && tail -f /dev/null
  "
```

### Triệu chứng trong log

```
✅ YugabyteDB Started        ← yugabyted KHÔNG có flag vẫn chạy được
bash: line 2: --base_dir=/home/yugabyte/yb_data: No such file or directory
bash: line 3: --listen=yb-node1: command not found
```

### Vì sao sai

YAML có 2 kiểu chuỗi nhiều dòng:

| Ký hiệu | Tên | Hành vi với dòng thụt sâu hơn |
|---|---|---|
| `>` | folded | **Giữ nguyên xuống dòng** |
| `\|` | literal | Giữ nguyên xuống dòng |

Vì các flag được thụt sâu hơn `bin/yugabyted start`, YAML giữ nguyên newline. Bash nhận được 6 lệnh riêng biệt:
1. `bin/yugabyted start` ← chạy OK với base_dir mặc định `/root/var/data`
2. `--base_dir=...` ← bash hiểu là tên lệnh → "No such file or directory"
3. `--listen=...` ← "command not found"
4. ... container exit 1.

### Code SỬA

```yaml
command: >-
  bash -c "bin/yugabyted start --base_dir=/home/yugabyte/yb_data --listen=yb-node1 --tserver_flags=ysql_max_connections=100 --ui=true && tail -f /dev/null"
```

### Khác biệt cốt lõi

| Trước | Sau | Tác dụng |
|---|---|---|
| `>` | `>-` | Strip trailing newline (an toàn hơn) |
| Flag trên 6 dòng riêng | Tất cả trên **1 dòng** bash | Bash nhận đúng 1 lệnh duy nhất |

> **Bài học**: Với `command:` trong docker-compose, **đừng tin** vào folded YAML để chia dòng. Luôn viết shell command trên 1 dòng, hoặc dùng dạng list `["bash", "-c", "..."]`.

---

## Trạng thái 2 — `exited (2)`: flag `--ui` thiếu giá trị

### Code TRUNG GIAN (vẫn lỗi)

Trong lúc thử fix, đã từng đổi `--ui=true` → `--ui`:

```yaml
command: >-
  bash -c "... --tserver_flags=ysql_max_connections=100 --ui && tail -f /dev/null"
```

### Triệu chứng

```
Error: argument --ui: expected one argument.
```

### Vì sao sai

YugabyteDB 2.20.1 yêu cầu flag `--ui` **phải kèm giá trị** (`true` / `false`), không nhận dạng boolean trần. Khác với nhiều CLI tool có "flag bật/tắt".

### Code SỬA

Khôi phục lại `--ui=true`:

```yaml
command: >-
  bash -c "bin/yugabyted start --base_dir=/home/yugabyte/yb_data --listen=yb-node1 --tserver_flags=ysql_max_connections=100 --ui=true && tail -f /dev/null"
```

> **Bài học**: Khi không chắc một flag nhận giá trị hay không, kiểm tra bằng `docker exec <container> bin/yugabyted start --help` thay vì đoán.

---

## Trạng thái 3 — `unhealthy`: healthcheck check sai chỗ

### Code TRUNG GIAN (container chạy nhưng compose báo unhealthy)

```yaml
healthcheck:
  test: ["CMD", "bash", "-c", "bin/yugabyted status | grep Running"]
  interval: 15s
  timeout: 10s
  retries: 10
```

### Triệu chứng

- `docker ps` thấy node1 ở trạng thái `(unhealthy)`.
- node2, node3 không bao giờ start: `dependency failed to start: container yb-node1 is unhealthy`.

### Vì sao sai

Có 2 vấn đề:

1. **Sai base_dir**: Lệnh start dùng `--base_dir=/home/yugabyte/yb_data`. Lệnh status không truyền base_dir → yugabyted đi tìm ở vị trí mặc định (`~/var/data`) và báo "Not running".
2. **Không có start_period**: yugabyted cần 30-60s để bootstrap (init universe, system catalog, master leader). Trong khoảng đó, status trả về fail. Healthcheck đếm các fail này → tới retries thứ 10 thì compose mark là unhealthy luôn, dù sau đó node có khoẻ.

### Code SỬA

```yaml
healthcheck:
  test: ["CMD", "bash", "-c", "bin/yugabyted status --base_dir=/home/yugabyte/yb_data | grep -E 'Running|Status.*Running'"]
  interval: 15s
  timeout: 10s
  retries: 20
  start_period: 60s
```

### Khác biệt cốt lõi

| Trước | Sau | Tác dụng |
|---|---|---|
| `bin/yugabyted status` | `bin/yugabyted status --base_dir=/home/yugabyte/yb_data` | Đọc đúng instance đang chạy |
| `grep Running` | `grep -E 'Running\|Status.*Running'` | Khớp output cả 2 dạng (cũ/mới) |
| (không có) | `start_period: 60s` | Cho yugabyted 60s "ân hạn" để bootstrap, fail trong giai đoạn này không tính |
| `retries: 10` | `retries: 20` | An toàn hơn nếu máy yếu |

> **Bài học**: Healthcheck trong compose không chỉ là "lệnh test có pass không", mà còn cần `start_period` cho service có cold-start chậm (DB, search engine, queue, v.v.).

---

## Trạng thái 4 — Tablet không tự split: ngưỡng mặc định quá cao cho demo

### Bối cảnh

Sau khi cluster healthy 3 nodes RF=3, bấm "Chèn dữ liệu" với 100.000-500.000 rows. Dashboard vẫn báo **3 tablets** đứng yên, không split.

### Triệu chứng

- ClusterMap badge: `3 nodes · 3 tablets` không thay đổi.
- TPS (writes/s) tăng bình thường → confirm data thực sự được chèn.
- Verify lượng data:
  ```sql
  SELECT count(*) FROM device_events;     -- ví dụ: 500000
  SELECT pg_size_pretty(pg_total_relation_size('device_events'));  -- ~50 MB
  ```

### Vì sao sai

Yugabyte 2.20.1 có 2 phase tablet splitting:

| Phase | Ngưỡng size mặc định | Số rows ước tính (bảng demo) |
|---|---|---|
| Low phase | **128 MB / tablet** | ~500.000 rows |
| High phase | 10 GB / tablet | ~40 triệu rows |

Với 500k rows chia trên 3 tablets, mỗi tablet chỉ ~17 MB → chưa chạm 128 MB → không split. Demo trông như "không hoạt động" trong khi thực ra đang đợi đủ data.

### Code SỬA

Thêm 4 cờ vào command của node1:

```yaml
command: >-
  bash -c "bin/yugabyted start --base_dir=/home/yugabyte/yb_data --listen=yb-node1 --fault_tolerance=zone --tserver_flags=ysql_max_connections=100,enable_automatic_tablet_splitting=true --master_flags=enable_automatic_tablet_splitting=true,tablet_split_low_phase_size_threshold_bytes=10485760,tablet_split_low_phase_shard_count_per_node=8 --ui=true && tail -f /dev/null"
```

### Giải thích các flag

| Flag | Ở đâu | Giá trị | Tác dụng |
|---|---|---|---|
| `enable_automatic_tablet_splitting=true` | tserver + master | true | Bật rõ tính năng (mặc định 2.20 đã true, set lại cho chắc) |
| `tablet_split_low_phase_size_threshold_bytes=10485760` | master | **10 MB** thay vì 128 MB | Tablet vượt 10 MB là split → nhanh hơn ~13 lần |
| `tablet_split_low_phase_shard_count_per_node=8` | master | 8 | Cho phép có tới 8 shards/node trong phase thấp (3×8=24 tablets tối đa) trước khi chuyển sang phase cao |

### Tại sao cần truyền cho **cả tserver và master**

- `enable_automatic_tablet_splitting` ảnh hưởng cả 2 process: master quyết định khi nào split, tserver thực hiện copy data.
- `tablet_split_low_phase_*` chỉ liên quan logic ra quyết định → master.

### Lưu ý quan trọng

Áp dụng cần `down -v` để xóa volume:
- Một số flag bootstrap-time (như `fault_tolerance`) lưu vào sys_catalog của master.
- Nếu chỉ restart container, master vẫn dùng config cũ → flag mới không có hiệu lực.

> **Bài học**: "Auto-feature default" của database thường được tune cho **production scale**, không cho demo. Khi build demo, tách rõ:
> - Tham số bản chất (RF, fault tolerance) → giữ giống production.
> - Tham số ngưỡng (split size, compaction trigger, v.v.) → hạ xuống cho demo dễ thấy hiệu ứng.
> Đừng "fake" số tablets bằng `SPLIT INTO N TABLETS` thủ công — đó không phải auto-splitting và không demo được tính tự động của hệ.

---

## Tóm tắt 4 nguyên tắc rút ra

1. **YAML không phải shell**: với `command:` đa dòng, ép tất cả về 1 dòng bash để tránh diễn giải sai newline.
2. **Mọi cờ truyền cho lệnh `start` đều phải truyền lại cho `status`**: `--base_dir`, `--listen`, v.v. — vì chúng định danh instance.
3. **Service nặng (DB, cluster) cần `start_period`**: healthcheck mặc định không phân biệt "đang khởi động" và "chết hẳn".
4. **Default của DB tune cho production, không cho demo**: hạ ngưỡng (split, compaction, flush) xuống nhỏ để demo thấy hiệu ứng nhanh; nhưng giữ tham số bản chất (RF, fault tolerance) như production.

## Quy trình reset sạch sau mỗi lần sửa

```powershell
rtk docker compose -f docker/docker-compose.yml down -v --remove-orphans
rtk docker compose -f docker/docker-compose.yml up -d
rtk docker ps                              # đợi node1 chuyển (healthy)
rtk docker logs -f yb-node1                # theo dõi log nếu cần
```

`-v` xóa volume — quan trọng vì metadata cũ ở base_dir cũ sẽ làm yugabyted refuse to start sau khi đổi cấu hình.
