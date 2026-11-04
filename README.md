Câu 1: Logic chuyển trạng thái được đặt ở đâu? Vì sao?

Trả lời:

Logic chuyển trạng thái được đặt tại TasksService (Service Layer), không đặt ở Controller hay trực tiếp ở Database.

Lý do:

Controller chỉ có nhiệm vụ nhận HTTP request và trả response — không chứa business logic.
Database không hiểu ngữ nghĩa nghiệp vụ (không thể tự biết TODO -> DONE là sai quy tắc).
Service layer là nơi duy nhất hiểu và bảo vệ invariant của domain: quy tắc chuyển trạng thái một chiều TODO -> IN_PROGRESS -> DONE được kiểm tra tại đây trước khi ghi vào database. Như vậy dù thêm bất kỳ endpoint nào khác trong tương lai (GraphQL, Worker, CLI...), quy tắc này vẫn luôn được thực thi nhất quán.
Câu 2: Nếu hai người cùng đổi trạng thái một task gần như cùng lúc, có thể xảy ra vấn đề gì? Bạn xử lý thế nào?

Trả lời:

Giải pháp hiện tại (Dựa trên Atomic Update của PostgreSQL):
Hiện tại hệ thống sử dụng thao tác cập nhật nguyên tử prisma.update({ where: { id } }) ở tầng Database. Với lưu lượng truy cập thấp và người dùng thông thường, nguy cơ xảy ra tranh chấp dữ liệu (Race Condition) ở mức thấp. Tuy nhiên, giải pháp này chưa ngăn chặn triệt để bài toán hai request đọc dữ liệu cùng một milisecond và ghi đè sai quy tắc nghiệp vụ.   Giải pháp tối ưu (Optimistic Locking chuẩn):
Để xử lý triệt để, hệ thống cần triển khai Optimistic Locking bằng cách bổ sung trường version: Int @default(1) vào model Task. Khi update, câu lệnh sẽ trở thành prisma.task.updateMany({ where: { id, version: currentVersion }, data: { status: newStatus, version: { increment: 1 } } }). Nếu version đã bị thay đổi bởi request khác trước đó, câu lệnh sẽ cập nhật 0 dòng và hệ thống sẽ ném lỗi 409 Conflict lập tức.

Câu 3: Nếu có thêm 2 giờ, bạn sẽ cải thiện phần nào đầu tiên?

Trả lời:

Ưu tiên 1 — Optimistic Locking cho Task Status (30 phút): Thêm trường version vào bảng tasks và xử lý concurrent update đúng cách như đã mô tả ở câu 2 — đây là phần có rủi ro kỹ thuật cao nhất hiện tại.

Ưu tiên 2 — Integration Test cho API (60 phút): Viết E2E test bằng Supertest gọi thực tế vào API: test toàn bộ luồng tạo → chuyển trạng thái → xóa task với database thật (test database riêng). Hiện tại chỉ có Unit Test cho Service, chưa test HTTP layer.

Ưu tiên 3 — UX Frontend (30 phút): Thêm Optimistic UI Update (cập nhật UI ngay lập tức trước khi API trả về) và Debounce cho ô tìm kiếm để giảm số lượng API call khi người dùng đang gõ.