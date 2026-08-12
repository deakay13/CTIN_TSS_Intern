# CTIN-TSS — Thiết kế rút gọn sơ đồ hành trình lãnh đạo

## Mục tiêu

Thay thế bản sơ đồ hành trình 16:9 hiện tại bằng một phiên bản tối giản, dễ quét mắt trong buổi thuyết trình cho lãnh đạo/khách hàng. Bản mới ưu tiên thông điệp quản trị và trình tự nghiệp vụ, không liệt kê danh mục chức năng.

Thông điệp cần giữ lại:

> CTIN-TSS biến yêu cầu hỗ trợ đa kênh thành một quy trình thống nhất, được điều phối, kiểm soát theo SLA và cải tiến bằng dữ liệu.

## Lý do thay đổi

Bản trước có sáu khối chính, hàng vai trò, dải SLA, ba khối nền tảng, các nhánh ngoại lệ và hơn năm mươi dòng năng lực. Mật độ này làm phân tán sự chú ý khỏi hành trình chính.

Phiên bản mới chỉ hiển thị các ý mà người xem cần nắm trong khoảng mười giây.

## Đối tượng và ngôn ngữ

- Đối tượng: lãnh đạo và khách hàng.
- Canvas: 1920 × 1080, tỷ lệ 16:9.
- Ngôn ngữ hiển thị: tiếng Việt thuần; `SLA` là ngoại lệ viết tắt chuẩn dự án.
- Không hiển thị mã module, tên SharePoint List, nội dung kỹ thuật, trạng thái triển khai hoặc mô tả chi tiết tính năng.

## Kiến trúc thông tin

### Hành trình chính

Sơ đồ đọc từ trái sang phải qua năm chặng:

| Thứ tự | Nhãn chính | Nhãn phụ |
| --- | --- | --- |
| 1 | Tiếp nhận | Đa kênh |
| 2 | Xác nhận | Chuẩn hóa thông tin |
| 3 | Điều phối | Tạo phiếu · Phân công |
| 4 | Xử lý theo SLA | Theo dõi · Phản hồi · Kết quả |
| 5 | Báo cáo & cải tiến | Dữ liệu cho quyết định |

Mỗi chặng chỉ có số thứ tự, một biểu tượng nét đơn, nhãn chính và nhãn phụ. Không có danh sách gạch đầu dòng bên trong khối.

### Bao quát phân hệ

Mặc dù không hiển thị mã module trên slide, nội dung được ánh xạ đủ phạm vi như sau:

| Phân hệ | Cách thể hiện trên sơ đồ |
| --- | --- |
| INT | Tiếp nhận và Xác nhận |
| TKT | Điều phối và Xử lý theo SLA |
| SLA | Dải kiểm soát thời gian dịch vụ ở chặng 3–4 |
| REP | Báo cáo & cải tiến |
| ADM | Nền tảng Quản trị |
| MDM | Nền tảng Dữ liệu |
| FRM | Nền tảng Biểu mẫu |

### Các lớp hỗ trợ

- Dải phía trên chặng 3–4: `SLA · Cam kết thời gian dịch vụ`.
- Dải nền phía dưới: ba biểu tượng và nhãn `Quản trị · Dữ liệu · Biểu mẫu`.
- Một mũi tên nét đứt từ chặng 5 quay về dải nền biểu thị chu trình cải tiến liên tục.

## Bố cục trực quan

- Header chỉ gồm tiêu đề ngắn và phụ đề.
- Hành trình chính đặt ở trung tâm canvas, gồm năm khối lớn có khoảng trắng rộng và một mũi tên liên tục.
- Dải SLA gọn, đặt ngay phía trên chặng Điều phối và Xử lý theo SLA.
- Dải nền tảng nằm dưới hành trình, không dùng card riêng cho từng năng lực.
- Chân slide chỉ có thông điệp: `Một quy trình thống nhất, kiểm soát được và đo lường được.`

Không hiển thị:

- hàng vai trò;
- nhãn tự động hóa;
- nhánh Reject, Duplicate, Pause, Resume, Escalation, Reopen hoặc Cancel;
- các danh sách năng lực/tính năng con;
- các dải phản hồi hoặc liên kết phụ ngoài một mũi tên cải tiến duy nhất.

## Phong cách

- Nền sáng, khoảng trắng rộng, có tính doanh nghiệp.
- Navy/xanh dương cho hành trình; teal cho kết quả/báo cáo; hổ phách chỉ dành cho SLA.
- Không dùng màu làm tín hiệu duy nhất: mỗi chặng, SLA và lớp nền đều có nhãn và biểu tượng.
- Biểu tượng vector nét đơn; không dùng emoji, ảnh trang trí hay gradient.
- Các pill chỉ dùng cho nhãn thụ động như SLA, không tạo cảm giác là nút thao tác.
- Chữ tiếng Việt dùng Segoe UI; tiêu đề lớn, nhãn chặng rõ, nhãn phụ ngắn.

## Tiêu chí nghiệm thu

- Người xem nhận ra trục năm chặng và hướng đọc trong khoảng mười giây.
- Không có danh sách chức năng trong bất kỳ chặng nào.
- Không có quá 18 cụm văn bản hiển thị, không tính số thứ tự.
- Mọi nhãn chặng và nhãn phụ đều đọc được ở kích thước trình chiếu 1280 × 720; không dùng chữ nhỏ hơn 24 px.
- Có đủ ý nghĩa của bảy phân hệ theo bảng ánh xạ, nhưng không làm tăng mật độ chữ.
- Dải SLA, dải nền và mũi tên cải tiến có thể phân biệt bằng cả chữ, biểu tượng lẫn cấu trúc.
- Không có chữ cắt/chồng lấn; không có đường nối đi qua chữ.
- SVG và PNG 1920 × 1080 có cùng nội dung và được kiểm tra trực quan trước bàn giao.

## Phạm vi thay đổi

- Cập nhật SVG và PNG tại thư mục visualization của task hiện có.
- Cập nhật đặc tả/plan liên quan trong repository.
- Không thay đổi mã nguồn ứng dụng, dependency, cấu hình hay các thay đổi worktree có sẵn.

