# Thiết kế chỉnh sửa mã nội bộ dự án

## Mục tiêu

Cho phép `Manager` và `UnitManager` sửa `ProjectInternalCode` của dự án hiện có ngay trên form chỉnh sửa, đồng thời giữ nguyên flow tự sinh mã hiện tại khi người dùng không chủ động đổi mã.

## Quyền

- `Manager`: được sửa mã nội bộ trên mọi dự án mà role này được phép chỉnh sửa, bao gồm dự án đã hoàn thành/hủy theo rule hiện tại.
- `UnitManager`: được sửa mã nội bộ khi `canEdit` hiện tại trả về `true`; dự án đã hoàn thành/hủy vẫn bị khóa.
- `Employee`: chỉ được xem mã nội bộ; backend từ chối nếu payload cố thay đổi mã.

## Giao diện

- Form tạo mới giữ nguyên ô `Mã nội bộ (không bắt buộc)`.
- Form chỉnh sửa hiển thị `CustomTextField` cho `Manager` và `UnitManager` có quyền sửa.
- `Employee` hoặc người không có quyền tiếp tục thấy mã ở dạng chỉ đọc.
- Khi chỉnh sửa, mã nội bộ không được để trống.

## Quy tắc cập nhật

1. Chuẩn hóa mã bằng `trim()` trước khi so sánh và lưu.
2. Nếu mã nhập khác mã hiện tại:
   - Chỉ `Manager` hoặc `UnitManager` được tiếp tục.
   - Kiểm tra trùng không phân biệt hoa/thường trên các dự án chưa xóa.
   - Không coi mã của chính dự án đang sửa là trùng.
   - Mã nhập tay được ưu tiên kể cả khi BU hoặc AM cũng thay đổi trong cùng lần lưu.
3. Nếu mã không đổi:
   - BU/AM không đổi: giữ nguyên mã.
   - BU hoặc AM đổi: tiếp tục tự sinh lại mã theo rule hiện tại.
4. Nếu mã thay đổi thành công, ghi lịch sử `Mã nội bộ: "mã cũ" ➔ "mã mới"`.

## Dữ liệu SharePoint

- Tiếp tục lưu vào cột `LST_Projects.ProjectInternalCode`.
- Không thêm cột hoặc list mới.
- Không migration và không tự cập nhật dữ liệu dự án cũ.
- `ProjectCode` không bị tác động.

## Xử lý lỗi

- Mã trống khi chỉnh sửa: báo `Mã nội bộ không được để trống khi chỉnh sửa.`
- Mã trùng: báo `Mã nội bộ "<mã>" đã tồn tại, vui lòng nhập mã khác.`
- Employee cố thay mã qua payload: báo `Bạn không có quyền thay đổi mã nội bộ của dự án.`
- Khi lỗi, không gọi repository update và không thay đổi SharePoint.

## Kiểm thử

- Manager đổi mã thành công.
- UnitManager có quyền sửa dự án đổi mã thành công.
- Employee leader không thể đổi mã.
- Mã trùng bị từ chối không phân biệt hoa/thường.
- Mã nhập tay thắng khi đồng thời đổi BU/AM.
- Mã không đổi và BU/AM đổi vẫn tự sinh theo rule hiện tại.
- Mã thay đổi được ghi vào lịch sử.
- TypeScript compiler đạt và phép quét mojibake toàn `src` vẫn sạch.

## Ngoài phạm vi

- Không thêm trạng thái phân biệt mã `Auto/Manual`.
- Không thay đổi rule sinh mã hiện tại.
- Không sửa dữ liệu lịch sử cũ.
- Không thực hiện thao tác Git.
