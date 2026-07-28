# Thiết kế AGENTS.md cho CTIN-TSS

## Mục tiêu

Tạo một file `AGENTS.md` ngắn gọn tại thư mục gốc để hướng dẫn AI làm việc nhất quán trong repository CTIN-TSS. File này đóng vai trò bản đồ kiến trúc và hàng rào an toàn, không sao chép lại tài liệu chi tiết trong `docs/`.

## Phạm vi

- Áp dụng cho toàn bộ repository.
- Viết bằng tiếng Việt.
- Tập trung vào cấu trúc hệ thống, ranh giới kiến trúc và các giới hạn khi chỉnh sửa.
- Không bắt buộc AI đọc tài liệu trong `docs/` trước mỗi thay đổi.
- Không quy định lệnh test hoặc build bắt buộc.

## Nội dung dự kiến

### Tổng quan công nghệ

Nêu ngắn gọn rằng CTIN-TSS sử dụng SPFx 1.20, React 17 và TypeScript 4.7.

### Ranh giới kiến trúc

- `src/core`: thành phần và hạ tầng dùng chung.
- `src/features`: mã nguồn được tổ chức theo từng nghiệp vụ.
- `src/webparts`: điểm khởi tạo và tích hợp SPFx.
- Tuân theo luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`.
- Tránh tạo phụ thuộc trực tiếp giữa các feature.

### Cấu hình môi trường

- Cho phép chỉnh sửa `.env` và `.env.staging` khi cấu hình tên bảng hoặc SharePoint List.
- Giữ tên biến đồng bộ giữa hai file; giá trị có thể khác theo môi trường.
- Không lưu mật khẩu, token, client secret hoặc thông tin nhạy cảm trong hai file.
- Khi đổi tên biến môi trường, cập nhật toàn bộ nơi sử dụng tương ứng.

### Quy tắc thay đổi

- Không làm mất hoặc ghi đè các thay đổi có sẵn trong worktree.
- Không refactor ngoài phạm vi yêu cầu.
- Không thêm dependency khi không cần thiết.
- Không cập nhật lockfile nếu dependency không thay đổi.
- Khi bàn giao, nêu các file đã sửa và rủi ro còn lại nếu có.

## Tiêu chí hoàn thành

- Có một file `AGENTS.md` tại thư mục gốc.
- Nội dung ngắn, rõ và không trùng lặp dài dòng với tài liệu hiện có.
- File phản ánh đúng các ranh giới kiến trúc và quy tắc cấu hình môi trường đã thống nhất.
- Không chứa yêu cầu bắt buộc đọc tài liệu, chạy test hoặc chạy build.
