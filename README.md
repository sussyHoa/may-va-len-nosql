# Mây & Len — Hệ thống Bán Len & Đồ Handmade Ứng dụng Đa CSDL NoSQL

Hệ thống thương mại điện tử chuyên về len sợi, dụng cụ đan móc, bộ kit DIY và sản phẩm thủ công Đà Lạt, xây dựng hoàn toàn trên kiến trúc **Polyglot Persistence (4 hệ quản trị CSDL NoSQL — không dùng RDBMS làm CSDL chính)**.

- **Học phần:** Cơ sở dữ liệu NoSQL — Khoa Công nghệ Thông tin, Trường Đại học Công Thương TP. Hồ Chí Minh (HUIT)
- **Nhóm thực hiện:** Nhóm 26 — Đặng Thái Hòa (`2001230254`), Lê Sony (`2001230759`), Mai Thị Hạnh Quyên (`2001230744`)
- **Giảng viên hướng dẫn:** Ngô Minh Anh Thư

---

## 1. Trải nghiệm trực tuyến 24/7 (Cloud Demo)

- **Website Khách hàng (Vercel):** https://may-va-len-web.vercel.app *(các trang chính: `/`, `/products`, `/studio`, `/account`, `/orders/track`, `/cart`)*
- **Trang Quản trị Admin (Vercel):** https://may-va-len-admin.vercel.app *(đủ 7 phân hệ: `/`, `/products`, `/categories`, `/orders`, `/marketing`, `/customers`, `/nosql-lab`)*
- **Backend API Health (Render):** https://may-va-len-api.onrender.com/api/v1/health/ready
- **Hạ tầng CSDL Cloud:** MongoDB Atlas (M0 Singapore), Upstash Redis (TLS), Neo4j AuraDB (Free)

> *Lưu ý:* Backend trên Render Free tự tạm ngủ sau 15 phút không có truy cập; ở lần mở đầu tiên chỉ cần chờ khoảng ~30 giây để máy chủ khởi động lại, sau đó toàn bộ hệ thống hoạt động bình thường.

---

## 2. Tính năng nổi bật (Web Khách hàng 8 trang & Admin Portal 7 phân hệ)

[Kế hoạch hoàn thiện và ma trận nghiệm thu 8 ca sử dụng](docs/KE_HOACH_HOAN_THIEN_NHOM_26.md) ghi lại chi tiết đối chiếu đặc tả, chạy demo, kiểm thử và cấu hình VNPAY Sandbox.

### Website Khách hàng (`apps/web`)
- **Tìm kiếm tức thì (Instant Search):** Ô tìm kiếm ngay trên Header gợi ý sản phẩm theo thời gian thực kèm hình ảnh và giá VND.
- **Danh mục 20 sản phẩm đa hình (Polymorphic Pattern) kèm ảnh chụp thực tế (`apps/web/public/images/products/`):**
  - **Len sợi (`yarn`):** Quản lý mã lô nhuộm (*Dye Lot*), thành phần sợi, trọng lượng và tồn kho nguyên tử theo từng biến thể (`$elemMatch` + `$inc`).
  - **Đồ thủ công (`handmade`):** Biểu mẫu **Cá nhân hóa (Custom Options)** giới hạn tối đa 25 ký tự (thêu tên, phối màu, ghi chú).
  - **Dụng cụ (`tool`) & Bộ tự đan móc (`diy_kit`):** Thông số kích cỡ kim, độ khó và hướng dẫn thực hành.
- **Xưởng Phối Len & Tính Cuộn Tự Động (`/studio`):** Chọn dự án thủ công, phối 1–4 màu len đồng bộ mã lô nhuộm (*Dye Lot*) với bản xem trước trực quan, tự tính số cuộn + kim móc khuyên dùng và thêm trọn bộ vào giỏ Redis bằng **1 click**.
- **Flash Sale Nguyên tử & Bảng Xếp Hạng Hot (`Redis DECR` + `Redis ZSET`):** Đếm ngược theo TTL và trừ suất nguyên tử có giới hạn **1 suất/khách** (`flashsale:slot:*`, `flashsale:claimed:*`), kết hợp Top sản phẩm được quan tâm thời gian thực (`leaderboard:hot_products`).
- **Tài khoản Khách hàng (`/account`), Wishlist & Mã giảm giá thật:** Đăng nhập/đăng ký (mật khẩu tối thiểu 8 ký tự), lưu sản phẩm yêu thích trên Redis (`wishlist:*`), xem kho mã giảm giá và áp mã giảm giá thật (`ma_giam_gia`: `MAYLEN10`, `HANDMADE50K`, `FREESHIP30`) trực tiếp khi đặt đơn.
- **Tra cứu tiến độ đơn hàng 7 trạng thái (`/orders/track`):** Nhập mã đơn để theo dõi từng công đoạn chế tác thủ công, thợ móc phụ trách, mã vận đơn và thanh toán **COD / VNPAY Sandbox**.
- **Đánh giá sản phẩm theo Subset Pattern:** Nhúng 3 đánh giá mới nhất (`recentReviews` với `$push` / `$sort` / `$slice: 3`) trực tiếp trong tài liệu sản phẩm và đồng bộ điểm trung bình.

### Trang Quản trị Admin (`apps/admin` — 7 phân hệ)
- **Dashboard Tổng quan (`/`):** 4 thẻ KPI, biểu đồ doanh thu theo tháng, phân bố 7 trạng thái đơn và cảnh báo biến thể sắp hết lô nhuộm.
- **Sản phẩm & Tồn kho (`/products`):** CRUD sản phẩm đa hình, tìm kiếm/lọc và cập nhật tồn kho biến thể.
- **Cây Danh mục & Mẫu thuộc tính (`/categories`):** Quản lý cấu trúc phân cấp `danh_muc`, mẫu thuộc tính và chặn xóa danh mục đang còn sản phẩm (`409 Conflict`).
- **Đơn hàng & Kanban Xưởng 7 trạng thái (`/orders`):** Chuyển đổi giữa **Dạng bảng ↔ Kanban Xưởng**, gán thợ móc len (`artisan`), xem yêu cầu cá nhân hóa và chạy **4 MongoDB Aggregation Pipelines** (bao gồm `$merge` đồng bộ rating).
- **Khuyến mãi & Điều phối Flash Sale (`/marketing`):** CRUD mã giảm giá trên MongoDB (`ma_giam_gia`) và reset suất + TTL Flash Sale trực tiếp trên Redis.
- **Khách hàng & Phân quyền RBAC (`/customers`):** Quản lý tài khoản và phân quyền `customer` / `artisan` với quy tắc **1 tài khoản Admin duy nhất cố định** (không thể tự hạ quyền hoặc tạo Admin thứ 2).
- **Trung tâm Giám sát 4 CSDL NoSQL (`/nosql-lab`):** 4 thẻ KPI + 4 tab chuyên biệt gồm **Neo4j Interactive Graph**, **Redis Live Keys & TTL** (có nút xóa cache), **MongoDB Kho & Lô nhuộm**, và **Cassandra Nhật ký chuỗi thời gian**.

---

## 3. Kiến trúc Monorepo & Vai trò 4 Cơ sở dữ liệu NoSQL

```text
nosql-develop/
├── apps/
│   ├── web/                # Website khách hàng (Next.js, cổng 3000)
│   ├── admin/              # Trang quản trị 7 phân hệ (Next.js, cổng 3001)
│   └── api/                # REST API trung tâm (NestJS, cổng 4000)
├── packages/
│   └── shared-types/       # Hợp đồng DTO, Zod schemas & tiện ích định dạng VND
├── database-scripts/
│   ├── mongodb/            # Chỉ mục (indexes/), Aggregation (stats-aggregation.js) & seed 20 sản phẩm
│   ├── cassandra/          # Schema & truy vấn chuỗi thời gian
│   ├── neo4j/              # Cypher tạo node, cạnh & truy vấn gợi ý
│   ├── redis/              # Demo giỏ hàng TTL & cache
│   ├── backup/             # Script sao lưu & khôi phục volume Docker
│   └── migrations/         # Script chuẩn hóa tên collection/bảng
├── docs/                   # Báo cáo tiểu luận, slide thuyết trình, đặc tả, video demo & sơ đồ
├── scripts/                # Script kiểm tra tích hợp (verify-foundation.mjs)
├── test/                   # Kiểm thử cấu trúc monorepo
├── render.yaml             # Render Blueprint deploy Backend API
└── compose.yaml            # Docker Compose khởi chạy 4 CSDL NoSQL
```

| CSDL NoSQL | Phiên bản & Cổng | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **MongoDB** (Document) | `mongo:8.0` (`127.0.0.1:27018`) | Nguồn dữ liệu nghiệp vụ chính (`danh_muc`, `san_pham`, `nguoi_dung`, `don_hang`, `danh_gia`, `ma_giam_gia`), tồn kho nguyên tử và 4 Aggregation Pipelines. |
| **Redis** (Key-Value) | `redis:8.4-alpine` (`127.0.0.1:6379`) | Giỏ hàng TTL (`cart:guest:*`, `cart:user:*`), cache sản phẩm (`cache:product:*`), danh sách yêu thích (`wishlist:*`), Flash Sale nguyên tử (`flashsale:*`) và bảng xếp hạng (`leaderboard:*`). |
| **Apache Cassandra** (Wide-Column) | `cassandra:5.0` (`127.0.0.1:9042`) | Nhật ký hành vi theo chuỗi thời gian (`handmade_activity.hoat_dong_nguoi_dung_theo_ngay`) với Partition Key & Clustering Key. |
| **Neo4j** (Graph) | `neo4j:2025.11` (`127.0.0.1:7474 / 7687`) | Đồ thị quan hệ (`User`, `Product`, `Category` với cạnh `BELONGS_TO`, `VIEWED`, `PURCHASED`, `SIMILAR_TO`) phục vụ gợi ý sản phẩm. |

> `apps/web` và `apps/admin` chỉ giao tiếp thông qua REST API của `apps/api` (`/api/v1`), không kết nối trực tiếp tới cơ sở dữ liệu.

---

## 4. Hướng dẫn cài đặt & Chạy cục bộ (Docker Compose)

> Nếu muốn triển khai trực tiếp lên Cloud 24/7 (Render + Vercel + Atlas + Upstash + AuraDB), xem hướng dẫn chi tiết tại [docs/DEPLOY_CLOUD_24_7.md](docs/DEPLOY_CLOUD_24_7.md).

### Yêu cầu môi trường
- **Node.js** `>= 24` và **npm** `>= 11`
- **Docker Desktop** (có Docker Compose)

### Bước 1: Chuẩn bị mã nguồn & biến môi trường
```powershell
git clone https://github.com/sussyHoa/may-va-len-nosql.git
cd may-va-len-nosql
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run build
```

### Bước 2: Khởi động 4 CSDL NoSQL
Mở **Docker Desktop**, sau đó chạy:
```powershell
docker compose up -d --wait --wait-timeout 300
docker compose ps
```
Đảm bảo cả 4 container (`mongodb`, `redis`, `cassandra`, `neo4j`) đều ở trạng thái **`healthy`**.

### Bước 3: Khởi động 3 ứng dụng

**Cách 1 — Chạy bản build sẵn (ổn định nhất cho demo trên Windows PowerShell):**
Mở 3 tab PowerShell tại thư mục gốc dự án và chạy mỗi tab 1 lệnh:
```powershell
# Tab 1 — Backend API (cổng 4000)
node --env-file=.env apps/api/dist/main.js

# Tab 2 — Website khách hàng (cổng 3000)
npm.cmd run start --workspace @handmade/web

# Tab 3 — Trang quản trị (cổng 3001)
npm.cmd run start --workspace @handmade/admin
```

**Cách 2 — Chạy chế độ phát triển đồng thời (Dev mode):**
```bash
node --env-file=.env ./node_modules/turbo/bin/turbo run dev --parallel --env-mode=loose
```

> Khi `apps/api` khởi động lần đầu, `CatalogBootstrapService` sẽ tự động nạp 4 danh mục và 20 sản phẩm mẫu từ `database-scripts/mongodb/seed/catalog.json` nếu collection `san_pham` chưa có dữ liệu.

### Đường dẫn truy cập cục bộ
- **Website khách hàng:** http://localhost:3000
- **Trang quản trị (Admin & Artisan):** http://localhost:3001
- **Kiểm tra sức khỏe 4 CSDL (Health API):** http://localhost:4000/api/v1/health/ready
- **Neo4j Browser:** http://localhost:7474

---

## 5. Kiểm thử & Xác minh hệ thống

```powershell
# Kiểm tra kiểu tĩnh TypeScript toàn workspace (5 packages/apps)
npm.cmd run typecheck

# Chạy toàn bộ Unit Tests & Integration Tests
npm.cmd test

# Kiểm tra cấu trúc monorepo
node --test test/foundation-layout.test.mjs

# Kiểm tra tích hợp trực tiếp trên cụm 4 CSDL đang chạy
node scripts/verify-foundation.mjs
```

---

## 6. Sao lưu & Dừng hệ thống

Trên máy nguồn (sau khi dừng 3 server ứng dụng):
```bash
bash database-scripts/backup/volumes.sh backup "$HOME/handmade-nosql-snapshot"
```

Trên máy đích (chạy trước lần đầu `docker compose up`, giữ `.env` khớp thông tin đăng nhập database và không commit `.env`/snapshot lên Git):
```bash
bash database-scripts/backup/volumes.sh restore "$HOME/handmade-nosql-snapshot"
docker compose up -d --wait --wait-timeout 300
```

Nếu cần tạo chỉ mục MongoDB thủ công bằng `mongosh`:
```bash
docker exec -i handmade-nosql-mongodb-1 mongosh \
  "mongodb://handmade_admin:handmade_dev_password@127.0.0.1:27017/handmade?authSource=admin" \
  < database-scripts/mongodb/indexes/catalog-indexes.js
```

- Dừng 3 ứng dụng web: nhấn `Ctrl + C` ở từng cửa sổ terminal đang chạy.
- Dừng 4 container CSDL nhưng **giữ nguyên toàn bộ dữ liệu**: `docker compose stop`
- Dừng và gỡ container (vẫn giữ named volumes): `docker compose down`

---

## 7. Tài liệu & Sản phẩm nộp kèm (`docs/`)

- **Báo cáo tiểu luận chuẩn HUIT:** `docs/Bao_Cao_Do_An_NoSQL.docx`
- **Slide thuyết trình bảo vệ đồ án:** `docs/Thuyet_Trinh_May_Va_Len_NoSQL.pptx`
- **Tài liệu đặc tả ứng dụng (SRS/SDS):** `docs/Nhom_26_Dạc_Ta_Ung_Dung.docx`
- **Video demo vận hành thực tế (HD 720p):** `docs/Demo_May_Va_Len_Cloud_24_7.mp4` & `docs/Demo_May_Va_Len_Full_NoSQL.mp4`
- **Hướng dẫn triển khai Cloud & nghiệm thu:** `docs/DEPLOY_CLOUD_24_7.md` & `docs/KE_HOACH_HOAN_THIEN_NHOM_26.md`
- **Sơ đồ kiến trúc & ảnh chụp giao diện thực tế:** `docs/diagrams/`
