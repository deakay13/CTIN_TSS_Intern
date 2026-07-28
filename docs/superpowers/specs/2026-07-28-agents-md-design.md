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

Nêu ngắn gọn rằng CTIN-TSS sử dụng SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8 và Gulp/SPFx build pipeline.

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

- Đọc file liên quan trước khi sửa; giữ cấu trúc thư mục, cách đặt tên và pattern hiện có.
- Không làm mất hoặc ghi đè các thay đổi có sẵn trong worktree.
- Không refactor ngoài phạm vi yêu cầu.
- Không thêm dependency khi không cần thiết.
- Không cập nhật lockfile nếu dependency không thay đổi.
- Không thay build tool, package manager, phiên bản Node hoặc file đóng gói khi chưa có yêu cầu rõ ràng.
- Không xóa file hoặc thêm tính năng, abstraction hay fallback mang tính phỏng đoán.
- Khi bàn giao, nêu các file đã sửa và rủi ro còn lại nếu có.

### Quy tắc cấu hình sinh tự động

- Không sửa trực tiếp `src/config/EnvConfig.ts`.
- Chỉnh `.env` hoặc `.env.staging` rồi để Gulp sinh lại `EnvConfig.ts`.

### Quy tắc SharePoint

- Xác minh internal field name thay vì suy ra từ display name.
- Xác minh payload cho lookup, person, date và choice trước khi ghi dữ liệu.
- Với list lớn, tránh truy vấn không giới hạn.
- Không dùng toán tử OData `ne` trên list lớn.
- Không đặt `$top >= 5000`; dùng kích thước trang nhỏ hơn và đi tiếp bằng `nextLink`.

### Quy tắc React và giao diện

- Giữ tương thích React 17 và Fluent UI v8; không đưa pattern React 18/19 hoặc UI/state library mới vào khi chưa được yêu cầu.
- Ưu tiên tái sử dụng `src/core/ui`, hooks và helpers trước khi tạo thành phần tương đương.
- Không khai báo React component bên trong một React component khác.

## Quy tắc HRM không kế thừa

- Quy tắc nghiệp vụ nhân sự, chấm công, chứng chỉ, `LĐCT`, `LST_Resources` và các lookup riêng của HRM.
- Quy tắc bắt buộc đọc tài liệu hoặc chạy test/build.
- Quy định dùng `pnpm`.
- Quy tắc PDF/Excel khi source TSS chưa có phạm vi sử dụng rõ.
- Quy tắc cấm sửa `src/core` và bắt buộc sao chép component sang feature.

## Tiêu chí hoàn thành

- Có một file `AGENTS.md` tại thư mục gốc.
- Nội dung ngắn, rõ và không trùng lặp dài dòng với tài liệu hiện có.
- File phản ánh đúng các ranh giới kiến trúc và quy tắc cấu hình môi trường đã thống nhất.
- File chứa các rule SPFx, SharePoint và React dùng chung đã được chọn lọc từ CTIN-HRM.
- Không chứa yêu cầu bắt buộc đọc tài liệu, chạy test hoặc chạy build.
