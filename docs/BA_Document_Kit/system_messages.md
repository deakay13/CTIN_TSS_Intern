# Đặc tả thông điệp hệ thống (System Message Catalog)

Tài liệu này quản lý tập trung toàn bộ các thông điệp hiển thị trên giao diện (UI Messages), thông báo lỗi (Error Messages), và hộp thoại xác nhận (Confirm Dialogs) của hệ thống **CTIN-TSS**. Việc chuẩn hóa danh mục này giúp BA, Lập trình viên và QA kiểm thử giao diện nhất quán, chuyên nghiệp.

---

## 1. HỘP THOẠI XÁC NHẬN (CONFIRM DIALOGS)

| Mã ID | Tác vụ | Nội dung hiển thị (Tiêu đề & Chi tiết) | Nút bấm | Trạng thái hiển thị |
|---|---|---|---|---|
| **MSG-CF-01** | Xóa Dự án (Feature PRJ) | **Tiêu đề:** Xóa dự án  <br>**Nội dung:** Bạn có chắc chắn muốn xóa dự án này không? Lưu ý: Dữ liệu nhật ký công việc đã ghi nhận cho dự án này sẽ KHÔNG bị xóa khỏi hệ thống. | - Xóa (Đỏ) <br>- Hủy (Trắng) | Xuất hiện khi click biểu tượng "Thùng rác" tại dòng dự án. |
| **MSG-CF-02** | Xóa Nhật ký (Feature REP) | **Tiêu đề:** Xóa nhật ký công việc  <br>**Nội dung:** Bạn có chắc chắn muốn xóa dòng nhật ký công việc này? Thao tác này không thể hoàn tác. | - Xóa (Đỏ) <br>- Hủy (Trắng) | Xuất hiện khi click "Xóa" tại dòng worklog của bản thân. |
| **MSG-CF-03** | Cảnh báo dữ liệu chưa lưu (Dirty State) | **Tiêu đề:** Bạn có dữ liệu chưa lưu  <br>**Nội dung:** Các thay đổi của bạn chưa được lưu lại. Bạn có chắc chắn muốn đóng và hủy bỏ các thay đổi này không? | - Hủy thay đổi (Đỏ) <br>- Tiếp tục sửa (Trắng) | Xuất hiện khi người dùng đã gõ dữ liệu vào Form (Tạo/Sửa) nhưng bấm nút "Hủy" hoặc click ra vùng trống bên ngoài Modal. |
| **MSG-CF-04** | Đồng bộ PMS | **Tiêu đề:** Xác nhận đồng bộ PMS  <br>**Nội dung:** Hệ thống sẽ tiến hành đồng bộ dữ liệu dự án từ PMS. Bạn có muốn tiếp tục không? | - Đồng bộ (Xanh) <br>- Hủy | Xuất hiện khi bấm nút "Đồng bộ" thủ công từ PMS. |

---

## 2. THÔNG BÁO LỖI KIỂM TRA HỢP LỆ (FORM VALIDATION MESSAGES)

### 2.1. Kiểm tra hợp lệ Dự án (Feature PRJ)
*Các thông điệp xuất hiện khi click "Lưu" form Dự án.*

| Mã Lỗi | Trường kiểm tra | Điều kiện kiểm tra | Câu thông báo lỗi hiển thị |
|---|---|---|---|
| **ERR-PRJ-01** | Tên dự án | Để trống | `Tên dự án là bắt buộc.` |
| **ERR-PRJ-02** | Công nghệ | Chọn 0 mục | `Vui lòng chọn ít nhất một công nghệ liên quan.` |
| **ERR-PRJ-03** | Phụ trách chính (Leader) | Để trống | `Người phụ trách chính (Leader) là bắt buộc.` |
| **ERR-PRJ-04** | Account Manager (AM) | Để trống | `Email AM là bắt buộc.` |
| **ERR-PRJ-05** | Account Manager (AM) | Sai định dạng | `Địa chỉ email AM không hợp lệ.` |
| **ERR-PRJ-06** | Khách hàng | Để trống | `Khách hàng là bắt buộc.` |
| **ERR-PRJ-07** | Giai đoạn (Milestone) | Chưa chọn | `Vui lòng chọn giai đoạn hiện tại của dự án.` |
| **ERR-PRJ-08** | Kết quả (Status) | Chưa chọn | `Vui lòng chọn kết quả dự án.` |

### 2.2. Kiểm tra hợp lệ Nhật ký công việc (Feature REP)
*Các thông điệp xuất hiện khi click "Lưu" form Tạo/Sửa Worklog.*

| Mã Lỗi | Trường kiểm tra | Điều kiện kiểm tra | Câu thông báo lỗi hiển thị |
|---|---|---|---|
| **ERR-REP-01** | Dự án | Để trống (khi Loại HĐ = Dự án) | `Vui lòng chọn dự án đang thực hiện.` |
| **ERR-REP-02** | Kế hoạch | Để trống (khi Loại HĐ ≠ Dự án) | `Vui lòng chọn kế hoạch liên quan.` |
| **ERR-REP-03** | Công nghệ | Chọn 0 mục | `Vui lòng chọn ít nhất một công nghệ.` |
| **ERR-REP-04** | Giai đoạn | Chưa chọn | `Vui lòng chọn giai đoạn công việc.` |
| **ERR-REP-05** | Kết quả | Chưa chọn | `Vui lòng chọn kết quả công việc.` |
| **ERR-REP-06** | Phạm vi công việc | Để trống (khi Loại HĐ = Dự án) | `Vui lòng chọn phạm vi công việc.` |
| **ERR-REP-07** | Thời lượng (Effort) | Để trống hoặc = 0 | `Thời lượng (effort) là bắt buộc.` |
| **ERR-REP-08** | Thời lượng (Effort) | Vượt quá phạm vi (0.5 - 7.0 ngày) | `Thời lượng effort của một dòng nhật ký phải nằm trong khoảng từ 0.5 đến 7.0 ngày.` |
| **ERR-REP-09** | Thời lượng (Effort) | Không phải bội số của 0.5 | `Thời lượng effort phải là bội số của 0.5 (ví dụ: 0.5, 1.0, 1.5...).` |
| **ERR-REP-10** | Mô tả công việc | Để trống hoặc dưới 10 ký tự | `Vui lòng nhập mô tả công việc chi tiết (tối thiểu 10 ký tự).` |
| **ERR-REP-11** | Tuần báo cáo | Trùng lặp hoặc khóa tuần | `Hệ thống đã khóa báo cáo của tuần này, không thể ghi nhận thêm.` |

---

## 3. THÔNG BÁO TÁC VỤ THÀNH CÔNG (SUCCESS ALERTS)

| Mã ID | Tác vụ nghiệp vụ | Thông báo hiển thị |
|---|---|---|
| **MSG-SC-01** | Tạo/Sửa Dự án thành công | `Đã lưu thông tin dự án thành công.` |
| **MSG-SC-02** | Xóa Dự án thành công | `Đã xóa dự án thành công.` |
| **MSG-SC-03** | Lưu Nhật ký công việc thành công | `Đã lưu nhật ký công việc thành công. Báo cáo tuần đã được tự động cập nhật.` |
| **MSG-SC-04** | Xóa Nhật ký công việc thành công | `Đã xóa dòng nhật ký công việc.` |
| **MSG-SC-05** | Bật theo dõi đồng bộ APC | `Đã liên kết và bật theo dõi dự án với hệ thống APC thành công.` |

---

## 4. THÔNG BÁO HỘP NHẬP LIỆU EXCEL (IMPORT HUB MESSAGES)

| Mã ID | Trạng thái / Tác vụ | Câu thông báo hiển thị |
|---|---|---|
| **MSG-IP-01** | Định dạng tệp tin sai | `Tệp tin tải lên không hợp lệ. Vui lòng chọn tệp tin Excel có định dạng .xlsx.` |
| **MSG-IP-02** | Thiếu sheet bắt buộc | `Cấu trúc tệp tin Excel không đúng. Tệp phải chứa 2 sheet tên là: 'Danh sách Dự án' và 'Nhật ký công việc'.` |
| **MSG-IP-03** | Đang chạy Validate | `Đang phân tích cấu trúc dữ liệu và kiểm tra các ràng buộc nghiệp vụ...` |
| **MSG-IP-04** | Phát hiện lỗi validate Excel | `Phát hiện lỗi validate dữ liệu Excel. Vui lòng nhấn nút 'Tải báo cáo lỗi' bên dưới để xem chi tiết từng dòng lỗi.` |
| **MSG-IP-05** | Validate thành công (Preview) | `Dữ liệu tệp Excel hợp lệ! Vui lòng kiểm tra lại thông tin tổng hợp hiển thị bên dưới trước khi thực thi import.` |
| **MSG-IP-06** | Đang thực thi Import | `Đang thực hiện import dữ liệu lên SharePoint... Vui lòng không đóng trình duyệt.` |
| **MSG-IP-07** | Import thành công 100% | `Đồng bộ dữ liệu thành công! Đã xử lý tất cả {prjCount} dự án và {worklogCount} dòng nhật ký công việc.` |
| **MSG-IP-08** | Import có lỗi phát sinh | `Đồng bộ hoàn tất nhưng phát hiện một số dòng import bị lỗi. Vui lòng tải báo cáo lỗi để kiểm tra chi tiết.` |
