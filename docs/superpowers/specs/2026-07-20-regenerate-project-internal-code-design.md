# Thiết kế sinh lại mã nội bộ tự động một lần

## Mục tiêu

Cho phép `Manager` và `UnitManager` chuyển một mã nội bộ đang nhập tay thành mã được SRM sinh tự động bằng một thao tác rõ ràng trên form chỉnh sửa.

## Giao diện

- Chỉ hiển thị nút `Sinh lại tự động` trên form chỉnh sửa khi người dùng có quyền sửa mã nội bộ.
- Nút bị vô hiệu hóa khi chưa có BU hoặc AM, form đang lưu hoặc dự án ở trạng thái chỉ đọc.
- Khi nhấn nút, form hiển thị trạng thái `Mã mới sẽ được tự động sinh khi cập nhật`.
- Chưa ghi dữ liệu SharePoint tại thời điểm nhấn nút.
- Người dùng có thể hủy yêu cầu sinh lại hoặc nhập mã bằng tay; nhập tay sẽ hủy trạng thái sinh tự động.

## Luồng lưu

1. Form gửi cờ tạm thời `regenerateInternalCode: true` cùng payload khi người dùng đã chọn sinh lại tự động.
2. Backend xác nhận người dùng là `Manager` hoặc `UnitManager` và vẫn có quyền sửa dự án.
3. Backend gọi rule `generateInternalCode` bằng BU/AM cuối cùng tại thời điểm lưu.
4. Mã mới được kiểm tra và ghi vào `LST_Projects.ProjectInternalCode` trong cùng lần cập nhật dự án.
5. Lịch sử ghi `Mã nội bộ: "mã cũ" ➔ "mã mới"`.

## Thứ tự ưu tiên

- Có cờ `regenerateInternalCode`: sinh mã tự động; giá trị đang hiển thị trong ô mã không được dùng làm mã cuối cùng.
- Không có cờ và người dùng đổi mã: lưu mã nhập tay theo quy tắc kiểm tra trùng hiện tại.
- Không có cờ, mã không đổi nhưng BU/AM đổi: giữ behavior tự sinh hiện tại.
- Không có thay đổi liên quan: giữ nguyên mã.

## Bảo mật và dữ liệu

- `Employee` không thấy nút và backend từ chối nếu tự chèn cờ vào request.
- `regenerateInternalCode` chỉ là dữ liệu điều khiển trong ứng dụng, không tạo cột SharePoint.
- Không migration và không tự sửa dự án cũ.
- Không tác động `ProjectCode` hoặc worklog.

## Xử lý lỗi

- Thiếu BU hoặc AM: không cho yêu cầu sinh lại và hiển thị thông báo rõ ràng.
- Không đủ quyền: báo `Bạn không có quyền sinh lại mã nội bộ của dự án.`
- Nếu lưu thất bại, dự án và mã cũ trên SharePoint giữ nguyên.

## Kiểm thử

- Manager và UnitManager có quyền có thể yêu cầu sinh lại.
- Employee bị backend chặn.
- Backend sinh theo BU/AM cuối cùng, kể cả khi BU/AM đổi sau lúc nhấn nút.
- Cờ sinh lại được ưu tiên hơn giá trị mã đang hiển thị.
- Hủy yêu cầu hoặc nhập tay trở lại flow sửa mã hiện tại.
- Lịch sử ghi đúng mã cũ và mã mới.
- TypeScript và targeted tests đạt; quét mojibake toàn source vẫn sạch.

## Ngoài phạm vi

- Không lưu chế độ `Auto/Manual` lâu dài.
- Không hiển thị trước mã tự sinh vì mã cuối cùng chỉ được quyết định an toàn tại lúc lưu.
- Không thêm cấu trúc SharePoint.
- Không thực hiện thao tác Git.
