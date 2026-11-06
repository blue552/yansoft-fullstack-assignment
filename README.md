# YANSOFT FULLSTACK ASSIGNMENT (2026-11)

Dự án fullstack hoàn chỉnh gồm 2 bài toán:
* **Bài 1:** Quản lý công việc (Task Management) - NestJS API + Next.js App Router UI + Tailwind CSS + Unit Tests.
* **Bài 2:** Hệ thống đặt vé & xử lý tranh chấp giữ chỗ (Ticket Booking & Concurrency) - NestJS API + Concurrency Integration Tests.

---

## ⚡ HƯỚNG DẪN CÀI ĐẶT & CHẠY DỰ ÁN TRONG 10 PHÚT

### 1. Yêu cầu môi trường
* Node.js v18+ (hoặc v20+)
* Docker & Docker Compose
* Git

---

### 2. Khởi động Database (PostgreSQL)
Mở terminal tại thư mục gốc của dự án:
```bash
# Khởi động container PostgreSQL 15 trong Docker
docker compose up -d
```
*(Database hoạt động tại `localhost:5432`, user: `postgres`, password: `postgres`, db: `yansoft_db`)*

---

### 3. Cài đặt và chạy Backend API (Port 3000)

```bash
cd api

# 1. Tạo file môi trường từ file mẫu
cp .env.example .env

# 2. Cài đặt dependencies
npm install

# 3. Đồng bộ Database Schema bằng Prisma
npx prisma migrate dev

# 4. Seed dữ liệu mẫu (3 Users: u1, u2, u3; 2 Sự kiện; 13 Ghế)
npx prisma db seed

# 5. Khởi động Backend API
npm run start:dev
```
Backend API sẽ hoạt động tại: **`http://localhost:3000`**

---

### 4. Chạy Unit Tests & Integration Tests

Tại thư mục `api`:
```bash
npm test
```
* Hệ thống chạy tự động **13/13 tests PASS 100%**:
  * Unit tests chuyển trạng thái một chiều Task (`TODO -> IN_PROGRESS -> DONE`).
  * Unit tests validation title Task (1-100 ký tự, cấm khoảng trắng rỗng).
  * Unit tests AuthGuard (kiểm tra header `x-user-id`).
  * **Integration tests Concurrency:** Giả lập 2 user cùng gửi request giữ đúng 1 ghế tại cùng 1 mili-giây (`Promise.allSettled`) $\rightarrow$ đúng 1 request thành công (`201 Created`), request còn lại bị từ chối với lỗi xung đột (`409 Conflict`).
  * **Integration tests Expiry:** Vé quá thời gian giữ chỗ $\rightarrow$ từ chối thanh toán và tự động mở lại ghế cho người khác đặt.

---

### 5. Cài đặt và chạy Frontend Web UI (Next.js - Port 3001)

Mở một cửa sổ terminal mới:
```bash
cd web

# 1. Tạo file môi trường từ mẫu
cp .env.example .env

# 2. Cài đặt dependencies
npm install

# 3. Khởi động Web UI (chạy trên port 3001 để tránh trùng với Backend port 3000)
npm run dev -- -p 3001
```
Mở trình duyệt truy cập: **`http://localhost:3001`** để trải nghiệm giao diện quản lý Task (Bài 1) đầy đủ tính năng:
* Tạo task mới, chỉnh sửa thông tin.
* Bộ lọc trạng thái (Status), độ ưu tiên (Priority), tìm kiếm tiêu đề thời gian thực.
* Phân trang (Pagination).
* Nút chuyển nhanh trạng thái một chiều (`TODO -> IN_PROGRESS -> DONE`).
* Xóa task kèm hộp thoại xác nhận.

---

### 6. Thử nghiệm nhanh API Bài 2 bằng REST Client (.http)

Trong thư mục `api` có sẵn file **`test-booking.http`**. Bạn có thể cài extension **REST Client** trong VS Code và bấm **Send Request** lần lượt từng kịch bản:
1. `GET /events/:id/seats` — Xem danh sách ghế kèm trạng thái tính toán (`AVAILABLE` / `HELD` / `SOLD`).
2. `POST /bookings` (không có header `x-user-id`) $\rightarrow$ nhận `401 Unauthorized`.
3. `POST /bookings` (header `x-user-id: u1`) $\rightarrow$ nhận `201 Created` (giữ chỗ thành công 5 phút).
4. `POST /bookings` (header `x-user-id: u2`, cùng ghế trên) $\rightarrow$ nhận `409 Conflict`.
5. `POST /bookings/:id/confirm` (header `x-user-id: u1`) $\rightarrow$ nhận `200 OK`, vé chuyển sang `CONFIRMED`.
6. `POST /bookings/:id/cancel` (header `x-user-id: u1`) $\rightarrow$ nhận `200 OK`, vé chuyển sang `CANCELLED`.
7. `GET /bookings/me` (header `x-user-id: u1`) $\rightarrow$ xem lịch sử các vé đã đặt.

---

## 📖 BÀI 1: TRẢ LỜI CÂU HỎI LÝ THUYẾT (MỤC 1.8)

### Câu 1: Logic chuyển trạng thái được đặt ở đâu? Vì sao?
**Trả lời:**
Logic chuyển trạng thái được đặt tại **`TasksService` (Service Layer)**, không đặt ở Controller hay trực tiếp ở Database.
* **Lý do:**
  * **Controller** chỉ có nhiệm vụ nhận HTTP request, parse dữ liệu và trả response — không được chứa business logic.
  * **Database** chỉ lưu trữ dữ liệu, không hiểu ngữ nghĩa nghiệp vụ domain (không thể tự biết `TODO -> DONE` là vi phạm quy tắc nếu không dùng trigger phức tạp).
  * **Service Layer** là nơi duy nhất hiểu và bảo vệ tính bất biến (invariant) của domain. Quy tắc chuyển trạng thái một chiều `TODO -> IN_PROGRESS -> DONE` được thực thi tập trung tại đây. Dù trong tương lai hệ thống có mở rộng thêm kênh gọi mới (GraphQL, Background Job, CLI Tool...), quy tắc nghiệp vụ này vẫn luôn được đảm bảo nhất quán.

### Câu 2: Nếu hai người cùng đổi trạng thái một task gần như cùng lúc, có thể xảy ra vấn đề gì? Bạn xử lý thế nào?
**Trả lời:**
* **Vấn đề:** Hiện tượng **Race Condition** (Tranh chấp dữ liệu). Giả sử Task đang ở trạng thái `TODO`. User A gửi lệnh chuyển sang `IN_PROGRESS`, cùng lúc User B gửi lệnh chuyển sang `DONE`. Cả 2 luồng đọc thấy trạng thái cũ là `TODO`. Luồng B kiểm tra thấy sai quy tắc nhưng nếu luồng A cập nhật xong trước thành `IN_PROGRESS`, thì request của B (nếu đọc lại sau 1ms) lại trở thành hợp lệ, hoặc ngược lại gây ghi đè dữ liệu không mong muốn (Lost Update).
* **Giải pháp xử lý triệt để (Optimistic Locking):**
  * Bổ sung trường `version: Int @default(1)` vào bảng `tasks`.
  * Khi cập nhật trạng thái, câu lệnh thực thi:
    ```typescript
    const result = await prisma.task.updateMany({
      where: { id, version: currentVersion },
      data: { status: newStatus, version: { increment: 1 } },
    });
    if (result.count === 0) {
      throw new ConflictException('Task was modified by another user. Please refresh.');
    }
    ```
  * Request nào đến trước sẽ cập nhật version lên `2`. Request đến sau kiểm tra thấy `version` trong DB không còn khớp với version mình vừa đọc $\rightarrow$ lập tức trả về lỗi `409 Conflict`.

### Câu 3: Nếu có thêm 2 giờ, bạn sẽ cải thiện phần nào đầu tiên?
**Trả lời:**
1. **Ưu tiên 1 — Triển khai Optimistic Locking cho Task (30 phút):** Áp dụng cơ chế versioning như đã nêu ở Câu 2 để loại bỏ hoàn toàn rủi ro race condition khi nhiều người dùng cùng thao tác.
2. **Ưu tiên 2 — Thêm Redis BullMQ cho Bài 2 (45 phút):** Bổ sung Delay Queue tự động phát sự kiện nhả ghế và chuyển status thành `EXPIRED` ngay khi hết 5 phút mà không cần chờ người dùng truy vấn.
3. **Ưu tiên 3 — Cải thiện UX Frontend (45 phút):** Thêm Debounce cho ô tìm kiếm Task (tránh spam API khi đang gõ phím), hiển thị Toast thông báo trạng thái chuyên nghiệp (thay vì `alert()`), và bổ sung Optimistic UI Update.

---

## 🛠️ THÔNG TIN BỔ SUNG THEO YÊU CẦU ĐỀ BÀI

### 1. Công cụ AI đã sử dụng & Cách sử dụng có trách nhiệm
* **Công cụ hỗ trợ:** Antigravity AI Assistant.
* **Mục đích sử dụng:**
  * Khởi tạo cấu trúc dự án (scaffolding boilerplate) ban đầu.
  * Hỗ trợ tra cứu nhanh cú pháp Prisma 6, thiết lập cấu hình Jest để xử lý xung đột ES Module của NestJS 12.
  * Hỗ trợ viết tài liệu và kịch bản test.
* **Trách nhiệm & Quyền kiểm soát:** Toàn bộ kiến trúc logic (cơ chế khóa `SELECT ... FOR UPDATE`, thiết kế database schema, kiểm soát trạng thái vé động) đều được lập trình viên trực tiếp phân tích, thẩm định từng dòng code, kiểm thử thực tế và chịu trách nhiệm 100%.

### 2. Thời gian hoàn thành
* **Tổng thời gian:** ~3.5 giờ.
  * Khởi tạo infra, Docker, Prisma schema: 30 phút.
  * Bài 1 (NestJS Task API + Next.js UI + Unit Tests): 75 phút.
  * Bài 2 (AuthGuard, Booking API, Concurrency Handling): 60 phút.
  * Integration Tests & DESIGN.md: 45 phút.
