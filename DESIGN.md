# DESIGN DOCUMENT: HỆ THỐNG ĐẶT VÉ VÀ XỬ LÝ TRANH CHẤP (BÀI 2)

Tài liệu này trình bày chi tiết kiến trúc dữ liệu, giải pháp xử lý tranh chấp đồng thời (Concurrency Control), và cơ chế chịu lỗi cho hệ thống Đặt vé & Giữ chỗ (Ticket Booking System) của YanSoft.

---

## 1. MÔ HÌNH DỮ LIỆU & QUY TẮC NGHIỆP VỤ (DATA MODEL)

### 1.1. Sơ đồ thực thể
* **User (`users`)**: Đại diện người dùng (`id`, `email`).
* **Event (`events`)**: Sự kiện biểu diễn (`id`, `name`, `startTime`, `status`: `UPCOMING | ONGOING | FINISHED`).
* **Seat (`seats`)**: Ghế ngồi thuộc sự kiện (`id`, `eventId`, `seatNumber`, `price`). Ghế có ràng buộc duy nhất `@@unique([eventId, seatNumber])` để đảm bảo không trùng số ghế trong cùng 1 sự kiện.
* **Booking (`bookings`)**: Lượt giữ chỗ/mua vé (`id`, `userId`, `eventId`, `seatId`, `status`: `PENDING | CONFIRMED | EXPIRED | CANCELLED`, `expiresAt`, `createdAt`, `updatedAt`).

### 1.2. Trạng thái ghế tính toán động (Computed State)
Trạng thái của ghế **không lưu cứng trong DB** mà được tính toán theo thời gian thực (Real-time) để tránh tình trạng dữ liệu không nhất quán (Stale State):
* **`SOLD`**: Khi tồn tại bản ghi booking có trạng thái `CONFIRMED`.
* **`HELD`**: Khi tồn tại bản ghi booking có trạng thái `PENDING` và `expiresAt > NOW()`.
* **`AVAILABLE`**: Chưa có ai đặt, hoặc booking cũ đã `CANCELLED`, hoặc `PENDING` nhưng đã quá hạn (`expiresAt <= NOW()`).

---

## 2. GIẢI QUYẾT 5 KỊCH BẢN TRANH CHẤP & CHỊU LỖI

### Kịch bản 1: Hai người cùng giữ một ghế gần như cùng lúc (Concurrent Hold)
* **Vấn đề:** User 1 và User 2 cùng gửi request giữ ghế A01 tại cùng một mili-giây. Nếu chỉ dùng `SELECT` thông thường, cả 2 luồng đều thấy ghế trống và cùng tạo 2 booking `PENDING` (Double Booking).
* **Giải pháp kỹ thuật (Pessimistic Row Locking):**
  * Sử dụng Prisma Interactive Transaction (`prisma.$transaction`) bọc toàn bộ luồng xử lý.
  * Ngay khi bắt đầu transaction, thực thi câu lệnh SQL:
    ```sql
    SELECT id FROM "seats" WHERE id = $seatId FOR UPDATE;
    ```
  * **Cơ chế:** PostgreSQL sẽ đặt một khóa độc quyền (Exclusive Row Lock) lên dòng của chiếc ghế đó trong bảng `seats`.
  * Luồng của User 1 chiếm khóa trước $\rightarrow$ User 2 buộc phải dừng lại chờ ở tầng Database.
  * User 1 kiểm tra ghế trống $\rightarrow$ tạo Booking `PENDING` thành công $\rightarrow$ Commit transaction $\rightarrow$ Nhả khóa.
  * User 2 được giải phóng khóa, đọc lại dữ liệu trong transaction của mình $\rightarrow$ Thấy ghế đã có booking `PENDING` còn hiệu lực $\rightarrow$ Ném ngay lỗi **`409 ConflictException`** (*"Seat is already held or booked by another user"*).
* **Lý do khóa bảng `seats` mà không khóa bảng `bookings`:** Vì ban đầu chiếc ghế chưa có ai đặt, bảng `bookings` chưa tồn tại dòng nào của ghế này để khóa; trong khi dòng của ghế trong bảng `seats` luôn luôn tồn tại sẵn.

---

### Kịch bản 2: Người dùng bấm "Xác nhận thanh toán" hai lần liên tiếp (Double Confirm)
* **Vấn đề:** Do mạng lag hoặc người dùng click đúp, 2 request `POST /bookings/:id/confirm` được gửi tới server gần như cùng lúc.
* **Giải pháp kỹ thuật (Atomic State Check inside Transaction):**
  * Quá trình confirm được đưa vào Transaction.
  * Kiểm tra trạng thái hiện tại của booking:
    ```typescript
    if (booking.status === BookingStatus.CONFIRMED) {
      throw new BadRequestException('Booking is already confirmed');
    }
    ```
  * Request 1 cập nhật trạng thái sang `CONFIRMED`.
  * Request 2 đến sau (hoặc chờ transaction 1 hoàn tất) kiểm tra thấy `status === CONFIRMED` $\rightarrow$ Ném lỗi `400 Bad Request` ngay lập tức, ngăn chặn việc kích hoạt thanh toán hoặc xuất vé lần 2.

---

### Kịch bản 3: Hết hạn giữ chỗ đúng lúc đang bấm thanh toán (Expiry during Confirm)
* **Vấn đề:** Người dùng giữ vé 5 phút. Đúng phút thứ 05:00.100 người dùng bấm xác nhận. Trong khi đó, người khác có thể vừa đặt lại ghế đó.
* **Giải pháp kỹ thuật (Strict Time Barrier inside Transaction):**
  * Trong transaction confirm, server kiểm tra:
    ```typescript
    const now = new Date();
    if (new Date(booking.expiresAt) <= now) {
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.EXPIRED },
      });
      throw new ConflictException('Booking hold time has expired. Please select seat again');
    }
    ```
  * Nhờ bọc trong transaction, thời điểm kiểm tra `now` mang tính nguyên tử. Nếu quá hạn dù chỉ 1 mili-giây, giao dịch bị từ chối, cập nhật sang `EXPIRED`, và trả về `409 Conflict`. Người dùng không bị trừ tiền oan cho một chiếc vé đã mất hiệu lực.

---

### Kịch bản 4: Server crash giữa chừng giao dịch (Server Crash mid-transaction)
* **Vấn đề:** Server bị mất điện/restart đột ngột ngay sau khi khóa ghế hoặc đang tạo booking.
* **Giải pháp kỹ thuật (ACID Guarantees của RDBMS):**
  * Hệ thống tận dụng triệt để tính chất **Atomicity** và **Durability** của PostgreSQL.
  * Mọi thao tác đều nằm trong Transaction. Nếu connection giữa NestJS và PostgreSQL bị đứt do server crash:
    * PostgreSQL tự động nhận diện kết nối bị ngắt và kích hoạt **`ROLLBACK`** toàn bộ dữ liệu chưa commit.
    * Mọi khóa hàng `FOR UPDATE` trên bảng `seats` tự động được giải phóng lập tức.
    * Database trở về trạng thái nguyên vẹn 100%, không bao giờ bị tình trạng "khóa chết" (Deadlock) hay dữ liệu rác.

---

### Kịch bản 5: Cơ chế Idempotency & Retry (Gọi lại an toàn khi mạng chập chờn)
* **Vấn đề:** Client gửi giữ chỗ, server đã tạo booking xong nhưng đường truyền trả về bị rớt mạng. Client thử gửi lại (Retry) cùng request đó.
* **Giải pháp mở rộng cho Production:**
  * Client tạo một `Idempotency-Key` (dạng UUID) gửi kèm trong Header request.
  * Server lưu `Idempotency-Key` vào Redis/Cache kèm kết quả response trong 10 phút.
  * Khi gặp request có cùng Key: Server trả lại kết quả đã tạo trước đó thay vì chạy lại logic tạo mới $\rightarrow$ Đảm bảo tính an toàn tuyệt đối khi mạng không ổn định.

---

## 3. ĐÁNH ĐỔI THIẾT KẾ (TRADE-OFFS) & ĐỊNH HƯỚNG MỞ RỘNG

1. **Pessimistic Locking vs Optimistic Locking:**
   * *Đánh đổi:* Pessimistic Lock (`FOR UPDATE`) có chi phí giữ kết nối DB cao hơn Optimistic Lock một chút.
   * *Lý do chọn:* Với hệ thống bán vé (Flash-sale), tỉ lệ tranh chấp trên các ghế đẹp (VIP) là cực kỳ cao (High Contention). Dùng Optimistic Lock sẽ khiến 99% request bị fail và phải retry liên tục gây nghẽn CPU. Pessimistic Lock giúp các luồng xếp hàng tuần tự và dứt điểm nhanh chóng.
2. **Xử lý vé hết hạn (Expired Booking Cleanup):**
   * *Hiện tại:* Hệ thống kiểm tra hạn động `expiresAt > now` trong câu truy vấn, không phụ thuộc vào cronjob nền.
   * *Mở rộng Production:* Cần bổ sung một Background Worker (dùng Redis BullMQ hoặc NestJS Schedule) quét định kỳ mỗi phút hoặc lắng nghe Redis Key Expiration để phát sự kiện nhả ghế lên WebSocket cho Frontend cập nhật theo thời gian thực.
3. **Mở rộng nhiều Server (Horizontal Scaling):**
   * Giải pháp `SELECT ... FOR UPDATE` hiện tại hoạt động an toàn tuyệt đối ngay cả khi chạy 10 máy chủ NestJS song song, vì điểm tập trung khóa (Lock Coordinator) nằm ở chính Database PostgreSQL.
   * Khi quy mô đạt hàng triệu lượt xem cùng lúc, có thể bổ sung tầng **Distributed Lock bằng Redis (Redlock)** trước khi request chạm vào PostgreSQL.
