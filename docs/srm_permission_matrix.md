# BÁO CÁO CƠ CHẾ PHÂN QUYỀN HỆ THỐNG CTIN-SRM

## 1. Cơ Chế Xác Định Vai Trò (Dynamic Role Resolution)
Hệ thống SRM tự động xác định vai trò của người dùng dựa trên vị trí tổ chức của họ trong danh sách phòng ban **`LST_Departments`** (đồng bộ từ HRM gốc):

*   **Manager (Trưởng/Phó Trung tâm):** Email thuộc cột `Manager` hoặc `DeputyManager` của phòng ban gốc (mã **`TVGP`**).
*   **UnitManager (Trưởng/Phó Phòng ban con):** Email thuộc cột `Manager` hoặc `DeputyManager` của các phòng ban con trực thuộc trung tâm `TVGP`.
*   **Employee (Nhân viên):** Toàn bộ nhân sự còn lại thuộc trung tâm hoặc phòng ban con.

---

## 2. Ma Trận Phạm Vi Dữ Liệu & Hành Động (Permission Matrix)

| Phân hệ / Tính năng | Manager (Trưởng/Phó Trung tâm) | UnitManager (Trưởng/Phó Phòng) | Employee (Nhân viên) |
| :--- | :--- | :--- | :--- |
| **Danh sách Dự án** | Xem toàn bộ dự án trong trung tâm. | Chỉ xem dự án có nhân sự phòng mình tham gia. | Chỉ xem dự án được gán (Leader/Member). |
| **Thêm mới Dự án** | Được phép (Hệ thống tự động sinh mã nội bộ). | Được phép (Hệ thống tự động sinh mã nội bộ). | **Không được phép** (Chỉ đọc). |
| **Chỉnh sửa Dự án** | Được phép chỉnh sửa mọi dự án (kể cả cập nhật BU/AM để sinh lại mã). | Chỉ chỉnh sửa dự án có nhân sự phòng mình tham gia. | **Không được phép** (Chỉ đọc). |
| **Xóa dự án (Soft Delete)** | Được phép xóa mềm (`IsDeleted = true`). | Chỉ xóa mềm dự án thuộc phạm vi quản lý. | **Không được phép** (Chỉ đọc). |
| **Đồng bộ mã APC** | Được phép bật/tắt theo dõi và liên kết mã dự án từ APC. | Được phép xem trạng thái đồng bộ của các dự án thuộc phạm vi. | Chỉ xem trạng thái đồng bộ các dự án tham gia. |
| **Ghi nhận Nhật ký (Worklog)**| Không tự tạo worklog cá nhân (để tránh sai số báo cáo). | Không tự tạo worklog cá nhân (để tránh sai số báo cáo). | Tự do tạo/sửa/xóa nhật ký công việc của chính mình. |
| **Báo cáo tuần / tháng** | Xem toàn trung tâm, xuất Excel báo cáo tháng kèm biểu đồ tự động. | Xem báo cáo & Dashboard của phòng ban mình quản lý. | Chỉ xem báo cáo cá nhân của mình. |
| **Import Hub (Excel)** | Được phép upload và import dữ liệu hàng loạt. | Được phép upload và import dữ liệu hàng loạt. | **Bị chặn hoàn toàn** (Ẩn tab trên Sidebar). |

---

## 3. Cơ Chế Import Dữ Liệu Từ Excel (Import Hub)
Quy trình import được chạy ngầm qua 5 bước để đảm bảo tính nhất quán:
1.  **Phân giải danh tính:** Ánh xạ mã nhân sự trong Excel sang email và SharePoint User ID của hệ thống.
2.  **Cập nhật/Tạo mới dự án:**
    *   *Dự án trùng tên:* Chỉ cập nhật thêm thành viên (Merge), **giữ nguyên Leader cũ** -> UnitManager không bị mất quyền quản lý/xem dự án của mình.
    *   *Dự án mới:* Tạo mới dự án và sinh mã nội bộ tự động dạng `[BU][AM][YY][NNN]`.
3.  **Dọn dẹp chống trùng:** Xóa toàn bộ worklog cũ có cùng cặp `[Nhân sự + Tuần + Năm]` có trong file Excel trước khi ghi mới.
4.  **Insert dữ liệu:** Nhập toàn bộ dữ liệu nhật ký mới.
5.  **Tổng hợp báo cáo:** Tự động kích hoạt luồng chạy nền tổng hợp báo cáo tuần của nhân viên (`LST_Reports`).

---

## 4. Đề Xuất Điểm Cần Sếp Xác Nhận (Feedback Points)
*   **Quyền của Phó phòng/Phó trung tâm (DeputyManager):** Hiện tại quyền hạn của Phó phòng ngang Trưởng phòng, Phó trung tâm ngang Trưởng trung tâm.
*   **Giới hạn quyền sửa của UnitManager:** UnitManager chỉ được sửa dự án có nhân sự phòng mình.
*   **Quyền Import Hub:** Hiện tại cả Manager và UnitManager đều có thể vào Import Hub. Sếp có muốn thu hẹp chỉ cho **Manager** sử dụng không?
