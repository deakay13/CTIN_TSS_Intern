# Thiết kế nút sinh lại mã nội bộ trong ô nhập liệu

## Mục tiêu

Đưa hành động `Sinh lại tự động` vào bên trong ô `Mã nội bộ` để giao diện gọn, chuyên nghiệp và không làm thay đổi cấu trúc form hoặc nghiệp vụ hiện có.

## Thiết kế được chọn

Mở rộng `CustomTextField` bằng prop tùy chọn `trailingAction`. Khi prop này tồn tại và trường là input một dòng, component hiển thị input và vùng hành động trong cùng một khung viền:

- Input chiếm toàn bộ phần không gian còn lại.
- Vùng hành động nằm bên phải, có đường phân cách nhẹ.
- Không dùng định vị tuyệt đối, vì vậy nút không che nội dung và bố cục vẫn ổn định khi thay đổi kích thước màn hình.
- Khung dùng `focus-within` để giữ hiệu ứng focus thống nhất với các control hiện tại.
- Các `CustomTextField` không truyền `trailingAction` tiếp tục render theo cấu trúc cũ, không đổi giao diện hoặc hành vi.

## Hành vi tại form dự án

- Chỉ Manager và UnitManager có quyền chỉnh sửa dự án mới thấy hành động.
- Trạng thái bình thường hiển thị `Sinh lại tự động` ở cuối ô.
- Sau khi nhấn, input ở trạng thái chỉ đọc và hành động đổi thành `Hủy`.
- Dòng `Mã mới sẽ được tự động sinh khi cập nhật.` hiển thị dưới ô.
- Quy tắc disabled hiện có vẫn giữ nguyên: thiếu BU/AM, form chỉ đọc hoặc đang lưu thì không thể yêu cầu sinh lại.

## Phạm vi dữ liệu và nghiệp vụ

Thay đổi này chỉ tác động cách hiển thị. Không thay đổi payload, service, quyền, quy tắc sinh mã, lịch sử thay đổi hoặc cấu trúc SharePoint.

## Kiểm tra

- Thêm kiểm tra cho biến thể input có `trailingAction` trước khi sửa component.
- Xác nhận biến thể không có action vẫn dùng cấu trúc cũ.
- Chạy targeted tests liên quan, TypeScript và quét lỗi mã hóa tiếng Việt trong `src`.

