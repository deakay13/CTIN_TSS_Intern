# Kế hoạch Triển khai: Import Hub (Phase 1: Nhập liệu ban đầu - Clean Slate)

Dựa trên phản hồi cực kỳ quan trọng của bạn, tôi đã điều chỉnh toàn bộ kiến trúc để phù hợp với kịch bản **"Khởi tạo dữ liệu hệ thống (Insert-only)"**.

## 1. Các Quy tắc Nghiệp vụ đã chốt
- **Dữ liệu trắng (Clean Slate):** Không cần cơ chế Upsert (Cập nhật). Hệ thống chỉ thực hiện Thêm mới (Insert). Mã nội bộ dự án sẽ được tự sinh bằng logic có sẵn của `ProjectRepository`.
- **Nhân sự chuẩn:** Không có nhân sự cũ, mọi mapping 100% dựa vào **Email M365** thực tế đang hoạt động.
- **Phân quyền (RBAC):** Chỉ những user có `SRMRole.Manager` mới nhìn thấy module "Import Hub" trên menu Sidebar.
- **Danh mục (Master Data):** Đã có sẵn trên SharePoint (Giai đoạn, Trạng thái, Loại DA...). Hệ thống Import sẽ tải danh sách này về client, sau đó đối chiếu tên trên Excel với tên Danh mục để lấy ra `ID` tương ứng.

## 2. File Template Excel Chuẩn (Đề xuất cho Sếp)
Vì Nhân sự và Danh mục đã có sẵn trên SharePoint, Template Excel sẽ cực kỳ tinh gọn, chỉ gồm 2 Sheet: Dự án và Nhật ký.

### Sheet 1: DỰ ÁN
*Mục đích: Đẩy danh sách Dự án vào, tự động gán ID của các nhân sự lấy từ LST_Employees.*
| Cột | Tên Cột | Bắt buộc | Ghi chú / Logic |
| :--- | :--- | :---: | :--- |
| A | Tên dự án | CÓ | Dùng tên này làm Key để map cho Sheet Nhật ký. |
| B | Khách hàng | CÓ | Tên đối tác/khách hàng. |
| C | Đơn vị / BU | CÓ | Mã BU (Ví dụ: TVGP). |
| D | AM phụ trách | CÓ | Tên hoặc Mã AM (Gắn liền với BU). |
| E | Người phụ trách (PM) | CÓ | Email của Leader. |
| F | Email Thành viên | CÓ | Các email cách nhau dấu phẩy. |
| G | Giai đoạn | CÓ | Bắt buộc (Theo PRJ-BR-06). |
| H | Kết quả | CÓ | Bắt buộc. |
| I | Công nghệ | CÓ | Các công nghệ cách nhau dấu phẩy (Theo PRJ-BR-02). |
| J | Ngày bắt đầu | Không | Định dạng DD/MM/YYYY. |
| K | Ngân sách | Không | Số (VNĐ). |
| L | Mô tả | Không | |

*(Mã dự án nội bộ hệ thống tự sinh, không yêu cầu nhập)*.

### Sheet 2: NHẬT KÝ (WORKLOG)
*Mục đích: Import dữ liệu công việc đã làm trong quá khứ.*
| Cột | Tên Cột | Bắt buộc | Ghi chú / Logic |
| :--- | :--- | :---: | :--- |
| A | Email Người làm | CÓ | Phải nằm trong danh sách PM/Members của Dự án ở Sheet 1. |
| B | Tên dự án | CÓ | Tên dự án tương ứng. |
| C | Tuần báo cáo | CÓ | Số Tuần (Ví dụ: 15). |
| D | Năm | CÓ | Số Năm (Ví dụ: 2026). |
| E | Loại công việc | CÓ | Dự án / Học tập / Hội thảo / Khác. |
| F | Tiến độ hiện tại | CÓ | Bắt buộc nếu là Dự án. |
| G | Phạm vi | CÓ | Bắt buộc nếu là Dự án (VD: Backend, Frontend). |
| H | Giai đoạn | CÓ | Cập nhật giai đoạn hiện tại. |
| I | Kết quả | CÓ | Cập nhật kết quả hiện tại. |
| J | Công nghệ | CÓ | Công nghệ sử dụng trong tuần. |
| K | Số giờ | CÓ | Phải là bội số của 0.5 (VD: 1.5, 4.0). |
| L | Mô tả công việc | CÓ | Nội dung chi tiết. |

## 3. Kiến trúc Batching (SPHttpClientBatch) & Giả lập Logic Offline
Hệ thống sẽ chạy Import với trình tự sau:

### Bước 1: Cache toàn bộ Master Data (RAM)
- Tải toàn bộ `LST_Employees` (để map Email -> SP ID và lấy `deptCode` cho Báo cáo tuần).
- Tải toàn bộ Danh mục (`LST_Categories`).
- Tải toàn bộ `LST_Departments` (để đối chiếu Cột BU của Dự án).
- Tải toàn bộ `ProjectInternalCode` đang có sẵn.

### Bước 2: Xử lý Sheet Dự Án (In-memory Generation)
- Quét qua từng dòng Dự án trong Excel.
- **Cross-Validation:** Kiểm tra BU có tồn tại không. Kiểm tra AM có trực thuộc BU đó không.
- **Tự sinh Mã nội bộ:** Chạy thuật toán sinh mã `BU + AM + YY + Sequence` trên RAM, tăng dần biến đếm để không bị trùng lặp giữa 100 dự án đang import.
- Gắn ID của Leader và Members từ Cache `LST_Employees`.
- Tạo payload cho Batch 1.

### Bước 3: Xử lý Sheet Nhật Ký & Gom nhóm Báo cáo (Local Aggregation)
- Quét qua từng dòng Nhật ký.
- **Cross-Validation:** Kiểm tra Email nhân viên có thực sự là Leader/Member của Dự án ở Sheet 1 hay không.
- Tạo payload cho Batch 2 (Insert vào `LST_WorkLog`).
- **Pre-compute Project History:** Không gọi hàm API `addHistory` thông thường (vì gây quá tải). Thay vào đó, ngay tại RAM, gom tất cả Worklog của từng Dự án, chuyển đổi thành mảng object History chuẩn và `JSON.stringify()`. Gắn trực tiếp chuỗi JSON này vào trường `Histories` của payload Dự án ở Batch 1. Nhờ vậy, Tab "Lịch sử" vẫn hiển thị đầy đủ timeline ngay sau khi import!
- **Tính toán Báo cáo tuần:** Tự động gom nhóm các dòng nhật ký theo `Tuần + Năm + Email`. Tính tổng `effort` theo loại (Project, Learning...). Lấy `deptCode` của nhân viên từ Cache `LST_Employees` để gắn vào trường `Department` (bắt buộc của `LST_Reports`).
- Tạo payload cho Batch 3 (Upsert vào `LST_Reports`).

### Bước 4: Kích hoạt 3 Lệnh Batch
- **Batch 1:** Đẩy toàn bộ Dự án lên `LST_Projects`.
- **Batch 2:** Đẩy toàn bộ Worklog lên `LST_WorkLog`.
- **Batch 3:** Đẩy toàn bộ Báo cáo đã gom lên `LST_Reports`.

*(Logic trên giúp loại bỏ hoàn toàn bước nhập Nhân sự thủ công, tránh sai sót dữ liệu và đảm bảo báo cáo thống kê chính xác tuyệt đối).*

## 4. Tối ưu Hiệu năng Toàn Hệ Thống (Performance Optimization)
Do dữ liệu Import có thể lên tới 5 năm (hàng chục nghìn Worklog), hệ thống được tối ưu sẵn:
- **Tối ưu Project List Filter (Đã xong):** Ở Màn hình Dự án (`useProjectListVM.ts`), khi người dùng lọc theo "Năm", hệ thống sẽ **không tải Worklog** nữa. Khi lọc theo "Tháng/Quý", hệ thống tính ra khoảng Tuần và dùng hàm `getByWeekRange` để chỉ tải chính xác dữ liệu của 4-13 tuần đó, tránh sập trình duyệt và vượt ngưỡng 5000 items của SharePoint.

## 5. Các bước Lập trình (Task List)
- **Step 1:** Nâng cấp `ListRepository.ts` thêm phương thức `addItemsInBatch(listTitle, items[])` bằng OData `$batch`. (Đã hoàn thành)
- **Step 2:** Thêm Route `/system-sync` và phân quyền hiển thị chỉ cho `SRMRole.Manager` tại `Sidebar.tsx`.
- **Step 3:** Khởi tạo UI Module `systemSync` (Có chức năng kéo thả Upload file và Preview 2 Tab dữ liệu).
- **Step 4:** Tích hợp `exceljs` để parse file và code logic `ImportValidationService` để map chéo dữ liệu.
- **Step 5:** Thực thi Insert (Gồm 3 Batch & thuật toán Pre-compute History), hiện Progress bar, tải file Error log nếu có dòng fail.
