# Hướng dẫn làm việc trong CTIN-TSS

## Phạm vi

File này áp dụng cho toàn bộ repository.

## Tổng quan

- Hệ thống sử dụng SPFx 1.20, React 17 và TypeScript 4.7.
- `src/core` chứa thành phần và hạ tầng dùng chung.
- `src/features` chứa mã nguồn theo từng nghiệp vụ.
- `src/webparts` là điểm khởi tạo và tích hợp SPFx.

## Kiến trúc

- Tuân theo luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`.
- Tránh tạo phụ thuộc trực tiếp giữa các feature.
- Chỉ đặt mã dùng chung thực sự trong `src/core`.

## Cấu hình môi trường

- Được phép chỉnh sửa `.env` và `.env.staging` khi cấu hình tên bảng hoặc SharePoint List.
- Giữ tên biến đồng bộ giữa hai file; giá trị có thể khác theo môi trường.
- Không lưu mật khẩu, token, client secret hoặc thông tin nhạy cảm trong hai file.
- Khi đổi tên biến môi trường, cập nhật toàn bộ nơi sử dụng tương ứng.

## Quy tắc thay đổi

- Không làm mất hoặc ghi đè thay đổi có sẵn trong worktree.
- Không refactor ngoài phạm vi yêu cầu.
- Không thêm dependency khi không cần thiết.
- Không cập nhật lockfile nếu dependency không thay đổi.
- Khi bàn giao, nêu các file đã sửa và rủi ro còn lại nếu có.
