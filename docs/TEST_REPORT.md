# Báo cáo Kiểm thử Hệ thống (Test Report)

**Dự án:** *Mây & Len — Handmade NoSQL Monorepo*

---

## 1. Chiến lược Kiểm thử (Test Strategy)

Toàn bộ tính năng trong hệ thống được phát triển theo quy trình **TDD (Red → Green → Refactor)** qua 4 lớp kiểm thử độc lập:

1. **Workspace & Infrastructure Tests (`test/foundation-layout.test.mjs`)**: Kiểm tra cấu trúc npm workspaces, quy tắc một lockfile duy nhất tại root và cấu hình healthcheck + named volumes + loopback port binding trong `compose.yaml`.
2. **Contract Tests (`packages/shared-types/test/*.test.ts`)**: Kiểm tra Zod runtime schemas cho giá nguyên VND, tồn kho không âm, phân trang, đăng ký/đăng nhập, giỏ hàng Redis, đơn hàng COD, đánh giá, log Cassandra và gợi ý Neo4j.
3. **Unit & Component Tests (`apps/api/src/**/*.spec.ts`, `apps/web/src/**/*.test.tsx`, `apps/admin/src/**/*.test.tsx`)**:
   - Kiểm tra `DatabaseHealthService`, `ProductsService`, `AuthService`, `CartsService` (TTL & gộp giỏ), `OrdersService` (chống bán vượt kho đồng thời & hủy đơn hoàn kho đúng 1 lần), `ReviewsService`, `ActivityLogsService` và `RecommendationsService` (Neo4j + fallback sang MongoDB).
   - Kiểm tra React components với Vitest + React Testing Library cho cả Customer Web và Admin Portal.
4. **End-to-End & Live Multi-DB Integration Tests (`apps/api/test/*.e2e-spec.ts` & `scripts/verify-foundation.mjs`)**: Kiểm tra toàn trình HTTP API kết nối trực tiếp tới 4 container thật (`mongodb`, `redis`, `cassandra`, `neo4j`).

---

## 2. Danh mục Kịch bản Kiểm thử Chính

| Mã Test | Mô tả kịch bản | Kết quả mong đợi | Trạng thái |
| --- | --- | --- | --- |
| `TC-01` | Kiểm tra cấu trúc Monorepo & Docker Compose 4 DB | 1 root `package-lock.json`, 4 DB có healthcheck & volume | **PASS** |
| `TC-02` | Liveness `/health/live` và Readiness `/health/ready` | `/health/live` trả 200 kể cả khi DB tắt; `/health/ready` trả 503 khi MongoDB tắt | **PASS** |
| `TC-03` | Hợp đồng giá số nguyên VND & phân trang Catalog | Chặn giá âm, giá số thực (`68000.5`), `page=0`, `sort` sai với HTTP 400 | **PASS** |
| `TC-04` | Tìm kiếm, lọc danh mục, sắp xếp & chi tiết sản phẩm MongoDB | Seed 4 danh mục & 12 sản phẩm; trả 404 cho slug không tồn tại | **PASS** |
| `TC-05` | Đăng ký, đăng nhập JWT & gộp giỏ hàng Redis có TTL | Tạo `cart:guest:{id}` (TTL 3 ngày), gộp sang `cart:user:{id}` (TTL 14 ngày) | **PASS** |
| `TC-06` | Đặt hàng COD đồng thời (Race Condition) & hủy đơn hoàn kho | 2 yêu cầu mua 2 sản phẩm khi kho còn 3: chỉ 1 đơn thành công, kho còn 1; hủy đơn hoàn kho đúng 1 lần | **PASS** |
| `TC-07` | Đánh giá đơn hàng `COMPLETED` & ghi log Cassandra | Chặn đánh giá đơn `PENDING`; ghi và truy vấn `handmade_activity.hoat_dong_nguoi_dung_theo_ngay` theo `(actor_id, day_bucket)` | **PASS** |
| `TC-08` | Gợi ý đồ thị Neo4j & cơ chế dự phòng MongoDB | Trả gợi ý từ Neo4j khi đồ thị hoạt động; tự động trả `mongodb-fallback` khi Neo4j lỗi | **PASS** |
| `TC-09` | Giao diện Customer Web & Admin Portal | Hiển thị giá `68.000đ`, chuyển tab chi tiết, lọc bảng admin, xác nhận xóa & xác nhận đơn COD | **PASS** |
