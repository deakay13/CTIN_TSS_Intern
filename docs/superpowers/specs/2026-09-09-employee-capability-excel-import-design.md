# Nhập Excel ma trận năng lực

## Mục tiêu

Cho phép quản trị viên khởi tạo năng lực cho khoảng 1.000 nhân viên bằng file Excel thay vì mở biểu mẫu cho từng người.

## Luồng người dùng

Tại trang **Ma trận năng lực**, người dùng có thể tải file mẫu hoặc mở bảng nhập Excel. File mẫu gồm sheet `Nhập năng lực` để nhập dữ liệu và sheet `Danh mục` để tra cứu mã nhân viên, lĩnh vực, chuyên môn, công nghệ, mức hỗ trợ và khu vực hợp lệ.

Sau khi chọn file `.xlsx`, hệ thống đọc và kiểm tra toàn bộ dòng trước khi ghi. Màn hình xem trước hiển thị tổng số dòng, số bản ghi mới, số bản ghi trùng bị bỏ qua và số dòng lỗi. Người dùng chỉ có thể xác nhận khi không còn dòng lỗi và có ít nhất một bản ghi mới.

## Dữ liệu nhập

Mỗi dòng biểu diễn một năng lực của một nhân viên, với các cột: `Nhân viên (Họ tên — Mã NV)`, `Lĩnh vực`, `Mã chuyên môn`, `Mã công nghệ`, `Mức hỗ trợ`, `Khu vực`, `Ngày bắt đầu`, `Ngày kết thúc` và `Trạng thái`. Dropdown nhân viên hiển thị Họ tên kèm Mã NV và được sắp xếp theo tên để dễ tìm.

- `Nhân viên (Họ tên — Mã NV)`, `Lĩnh vực`, `Mức hỗ trợ`, `Khu vực` và `Ngày bắt đầu` là bắt buộc.
- `Mã chuyên môn`, `Mã công nghệ` và `Ngày kết thúc` có thể để trống theo data contract hiện tại.
- `Trạng thái` mặc định là `Hoạt động`; chấp nhận `Hoạt động` hoặc `Ngừng hoạt động`.
- Hệ thống tách Mã NV khỏi lựa chọn `Họ tên — Mã NV` để đối chiếu; mã vẫn là khóa import. Tên tiếng Việt từ `LST_Employees.Title` dùng để hiển thị trong sheet danh mục, lựa chọn và kết quả xem trước.
- File mẫu cũ có cột `Mã nhân viên` và giá trị chỉ gồm mã vẫn được chấp nhận.
- Chuyên môn phải thuộc lĩnh vực; công nghệ phải thuộc chuyên môn.
- Ngày dùng định dạng `dd/mm/yyyy`; ngày kết thúc không được trước ngày bắt đầu.

## Quy tắc ghi dữ liệu

Bản ghi có cùng nhân viên, lĩnh vực, chuyên môn, công nghệ và khu vực với dữ liệu hiện hữu hoặc dòng trước đó trong file được đánh dấu trùng và tự động bỏ qua. Bản đầu chỉ tạo bản ghi mới, không cập nhật hoặc kích hoạt lại dữ liệu cũ.

Việc xác thực quyền tiếp tục dùng `adm.team.manage`. Policy và service xác thực lại dữ liệu ở thời điểm xác nhận để tránh ghi sai khi danh mục thay đổi sau bước xem trước. Repository tiếp tục dùng contract và payload SharePoint hiện có.

## Trạng thái và khả năng truy cập

Bảng nhập có trạng thái chưa chọn file, đang kiểm tra, lỗi đọc file, kết quả xem trước, đang lưu và thành công. Lỗi hiển thị số dòng và lý do. Nút có tên truy cập, trạng thái tải/khóa rõ ràng và kích thước phù hợp mobile. Giao diện được kiểm tra tại 390px, 900px và 1440px.

## Giới hạn bản đầu

Chỉ nhận `.xlsx` theo đúng cấu trúc mẫu. Không hỗ trợ ánh xạ cột tùy ý, cập nhật bản ghi hiện hữu, xuất file lỗi hoặc tiếp tục nhập một phần khi file còn lỗi.
