# Trả về projection đầy đủ sau khi cập nhật Dự án

## Mục tiêu

Sau khi cập nhật Dự án, table hiển thị cùng tên Khách hàng, SLA và Nhóm hỗ trợ như form vừa lưu.

## Nguyên nhân đã xác nhận

SharePoint lưu đúng lookup ID 83, 25 và 5. Lần đọc lại mặc định chỉ có các ID này nên mapper tạo nhãn dự phòng `Khách hàng #83`, `SLA 25` và `Nhóm hỗ trợ #5`. Projection đầy đủ có `$select`/`$expand` đã trả về đúng các tên hiển thị.

## Thiết kế

Trong `SupportProjectCommandRepository.update`:

1. Giữ nguyên payload và lệnh cập nhật hiện tại.
2. Sau update, dùng bản ghi projection đầy đủ hiện đã tải trong `logUpdateDiagnostics`.
3. Trả về `SupportProjectMapper.mapProject(fullProjectionRaw)` cho ViewModel/table.
4. Nếu projection chẩn đoán không tải được, dùng nguyên fallback hiện tại từ lần đọc mặc định để không che lỗi cập nhật thành công.

Không thay đổi UI, model, dữ liệu SharePoint hoặc quy tắc lookup. Log JSON hiện có tiếp tục giữ để xác minh sau sửa.

## Kiểm thử

Unit test sẽ xác nhận `update` trả về Khách hàng, SLA và Nhóm hỗ trợ từ projection đầy đủ; test fallback xác nhận vẫn trả về bản ghi mặc định nếu projection không tải được.

## Tiêu chí thành công

- Cập nhật bản ghi 68 trả về `Lê Quang Huy`, `SLA-123`, `Network Support Nam`.
- Không thay đổi các giá trị gửi SharePoint.
- Test project repositories/mapper và bundle SPFx đều pass.
