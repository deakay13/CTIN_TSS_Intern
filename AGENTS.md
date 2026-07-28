# Hướng dẫn làm việc trong CTIN-TSS

## Phạm vi

File này áp dụng cho toàn bộ repository.

## Tổng quan

- Hệ thống sử dụng SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8 và Gulp/SPFx build pipeline.
- `src/core` chứa thành phần và hạ tầng dùng chung.
- `src/features` chứa mã nguồn theo từng nghiệp vụ.
- `src/webparts` là điểm khởi tạo và tích hợp SPFx.

## Kiến trúc

- Tuân theo luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`.
- Tránh tạo phụ thuộc trực tiếp giữa các feature.
- Chỉ đặt mã dùng chung thực sự trong `src/core`.
- Ưu tiên tái sử dụng `src/core/ui`, hooks và helpers trước khi tạo thành phần tương đương.

## React và giao diện

- Giữ tương thích React 17 và Fluent UI v8.
- Không đưa pattern React 18/19 hoặc UI/state library mới vào khi chưa được yêu cầu.
- Không khai báo React component bên trong một React component khác.

## Cấu hình môi trường

- Được phép chỉnh sửa `.env` và `.env.staging` khi cấu hình tên bảng hoặc SharePoint List.
- Giữ tên biến đồng bộ giữa hai file; giá trị có thể khác theo môi trường.
- Không lưu mật khẩu, token, client secret hoặc thông tin nhạy cảm trong hai file.
- Khi đổi tên biến môi trường, cập nhật toàn bộ nơi sử dụng tương ứng.
- Không sửa trực tiếp `src/config/EnvConfig.ts`; chỉnh file môi trường rồi để Gulp sinh lại file này.

## SharePoint

- Xác minh internal field name thay vì suy ra từ display name.
- Xác minh payload cho lookup, person, date và choice trước khi ghi dữ liệu.
- Với list lớn, tránh truy vấn không giới hạn và không dùng toán tử OData `ne`.
- Không đặt `$top >= 5000`; dùng kích thước trang nhỏ hơn và đi tiếp bằng `nextLink`.

## Quy tắc thay đổi

- Đọc file liên quan trước khi sửa; giữ cấu trúc thư mục, cách đặt tên và pattern hiện có.
- Không làm mất hoặc ghi đè thay đổi có sẵn trong worktree.
- Không refactor ngoài phạm vi yêu cầu.
- Không thêm dependency khi không cần thiết.
- Không cập nhật lockfile nếu dependency không thay đổi.
- Không thay build tool, package manager, phiên bản Node hoặc file đóng gói khi chưa có yêu cầu rõ ràng.
- Không xóa file hoặc thêm tính năng, abstraction hay fallback mang tính phỏng đoán.
- Khi bàn giao, nêu các file đã sửa và rủi ro còn lại nếu có.
