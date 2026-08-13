# Chẩn đoán lệch dữ liệu sau khi cập nhật Dự án

## Mục tiêu

Khi người quản trị lưu chỉnh sửa Dự án, Console trình duyệt phải cho biết giá trị của từng trường ở các giai đoạn ghi và đọc lại dữ liệu. Điều này xác định được trường nào bị đổi hoặc bị map sai trước khi bảng hiển thị.

## Phạm vi

Chỉ bổ sung chẩn đoán cho thao tác cập nhật Dự án trong `SupportProjectCommandRepository.update`. Không đổi dữ liệu SharePoint, không đổi UI, không thay đổi logic mapping hay payload hiện hữu.

## Thiết kế

Sau khi payload lookup đã được phân giải và sau khi SharePoint cập nhật thành công, repository sẽ lấy hai ảnh chụp dữ liệu:

1. Bản ghi trả về ngay sau cập nhật theo truy vấn hiện có (`readBackRaw`).
2. Bản ghi cùng ID được tải qua projection đầy đủ, dùng đúng `$select`/`$expand` như luồng danh sách (`fullProjectionRaw`).

Một log JSON có nhãn ổn định sẽ gồm:

- `projectId`, `formDraft`, `sharePointPayload`
- `readBackRaw`, `readBackMapped`
- `fullProjectionRaw`, `tableRow`
- `mismatches`: chỉ các trường `code`, `projectName`, `customerName`, `owningRegion`, thời hạn Service, `slaPolicy`, `supportTeam`, `status`, `isActive` có giá trị khác nhau giữa form, bản ghi đọc lại và bản ghi dành cho table.

Giá trị `Date` được chuẩn hoá để JSON không mất thông tin ngày. Các lỗi khi tải projection chẩn đoán không được che giấu lỗi cập nhật chính: chúng được ghi riêng và vẫn giữ hành vi trả về hiện tại.

## Kiểm thử và xác minh

Thêm unit test cho repository command để xác nhận log chứa bốn lớp dữ liệu và phát hiện mismatch lookup. Chạy test liên quan và TypeScript/build check phù hợp. Sau đó người dùng sửa một Dự án trên trình duyệt và gửi JSON log nếu table vẫn lệch.

## Tiêu chí thành công

- Một lần cập nhật tạo một JSON log có cấu trúc cố định.
- JSON cho biết rõ field nào lệch và giá trị tại từng chặng.
- Luồng cập nhật thành công/thất bại giữ nguyên hành vi hiện có.
