# Sơ đồ dòng màn hình (Screen Flow / User Journey)

Sơ đồ dưới đây thể hiện toàn bộ luồng di chuyển giữa các màn hình, các hộp thoại (Modal), và bảng điều khiển (Panel) của hệ thống **CTIN-TSS** dựa trên cấu trúc source code thực tế.

---

## 1. SƠ ĐỒ MERMAID TỔNG THỂ

```mermaid
stateDiagram-v2
    [*] --> Login: Truy cập SPFx WebPart
    Login --> Dashboard: Đăng nhập thành công

    state Dashboard {
        [*] --> MainDashboard: Xem KPI Cards & Biểu đồ tổng quan
        MainDashboard --> AppendixModal: Click "Bảng kê chi tiết" (Phụ lục 02)
        AppendixModal --> NarrativePanel: Click dòng/Narrative (Xem chi tiết worklog)
        NarrativePanel --> AppendixModal: Đóng Panel
        AppendixModal --> MainDashboard: Đóng Modal
    }

    state "Quản lý Dự án (Feature PRJ)" as ProjectModule {
        [*] --> ProjectList: Xem danh sách dự án (Search/Filter)
        ProjectList --> CreateProjectModal: Click "Tạo mới" (Chỉ Manager/UnitManager)
        CreateProjectModal --> ProjectList: Hủy / Lưu thành công
        ProjectList --> EditProjectModal: Click "Chỉnh sửa" (Chỉ Manager/UnitManager)
        EditProjectModal --> ProjectList: Hủy / Lưu thành công
        ProjectList --> DeleteConfirm: Click "Xóa"
        DeleteConfirm --> ProjectList: Hủy / Xác nhận xóa (Xóa mềm)
        ProjectList --> AssignMembersPanel: Click "Gán nhân sự"
        AssignMembersPanel --> ProjectList: Đóng / Lưu thành công
        ProjectList --> SyncTimelineModal: Click "Đồng bộ APC" / "Theo dõi"
        SyncTimelineModal --> ProjectList: Đóng
    }

    state "Nhật ký & Báo cáo (Feature REP)" as ReportModule {
        [*] --> TabSelection: Chọn Tab chức năng
        
        state TabSelection {
            [*] --> WorklogTab: Tab "Nhật ký công việc"
            [*] --> WeeklyReportTab: Tab "Báo cáo tuần" (Manager/UnitManager)
            [*] --> MonthlyReportTab: Tab "Báo cáo tháng" (Manager)
        }

        WorklogTab --> CreateWorklogModal: Click "Tạo nhật ký" (Mọi thành viên TVGP)
        CreateWorklogModal --> WorklogTab: Hủy / Lưu thành công
        WorklogTab --> EditWorklogModal: Click "Chỉnh sửa worklog"
        EditWorklogModal --> WorklogTab: Hủy / Lưu thành công
        WorklogTab --> DeleteWorklogConfirm: Click "Xóa worklog"
        DeleteWorklogConfirm --> WorklogTab: Hủy / Xác nhận xóa

        WeeklyReportTab --> WeeklyDetailPanel: Click chọn nhân viên (Xem chi tiết báo cáo tuần)
        WeeklyDetailPanel --> WeeklyReportTab: Đóng Panel

        MonthlyReportTab --> ExportModal: Click "Xuất báo cáo" (Mở ExportOptionsModal)
        ExportModal --> ExcelDownload: Chọn kỳ & cấu hình -> Click "Tải xuống"
    }

    state "Nhập liệu Excel (Import Hub - Feature SYNC)" as SyncModule {
        [*] --> UploadScreen: Kéo thả / Chọn file Excel
        UploadScreen --> ValidationProgress: Click "Bắt đầu tải" -> Hệ thống chạy Validate Level 1 & 2
        ValidationProgress --> ErrorReport: Validate lỗi -> Tải file báo cáo lỗi Excel
        ValidationProgress --> PreviewScreen: Validate OK -> Xem trước dữ liệu (Dự án & Worklog)
        PreviewScreen --> ImportExecution: Xác nhận -> Hệ thống Import (Dự án -> Worklog -> Báo cáo tuần)
        ImportExecution --> ImportResult: Hiển thị tỉ lệ thành công & lỗi
        ImportResult --> UploadScreen: Hoàn thành / Quay lại
    }

    Dashboard --> ProjectModule: Click Menu "Dự án"
    Dashboard --> ReportModule: Click Menu "Nhật ký công việc" / "Báo cáo"
    Dashboard --> SyncModule: Click Menu "Đồng bộ hệ thống" (Chỉ Admin/Manager)

    ProjectModule --> Dashboard: Click Logo/Dashboard Menu
    ReportModule --> Dashboard: Click Logo/Dashboard Menu
    SyncModule --> Dashboard: Click Logo/Dashboard Menu
```

---

## 2. MÔ TẢ CHI TIẾT CÁC LUỒNG DI CHUYỂN CHÍNH

### 2.1. Luồng xem chi tiết báo cáo từ Dashboard (User Journey 1)
1. **Điểm bắt đầu:** Người dùng (`Manager`/`UnitManager`) ở màn hình Dashboard chính, đọc biểu đồ **Phân bổ nhân sự**.
2. **Hành động 1:** Nhấn nút **Bảng kê chi tiết**.
   * *Hệ thống chuyển sang:* Mở Modal **Phụ lục 02** hiển thị bảng dữ liệu tổng hợp dự án, vai trò, các gói công việc (KS, GP, BC...) và tổng effort của từng nhân viên.
3. **Hành động 2:** Người dùng muốn xem chi tiết công việc cụ thể của một nhân viên nên click vào một dòng hoặc một ô trong bảng.
   * *Hệ thống chuyển sang:* Mở Side Panel bên phải hiển thị toàn bộ nội dung công việc (Mô tả chi tiết, kế hoạch tuần tới, khó khăn, đề xuất) tương ứng với bản ghi đó.
4. **Hành động 3:** Đóng Panel để quay lại bảng kê Phụ lục, hoặc đóng Modal Phụ lục để trở lại màn hình Dashboard chính.

### 2.2. Luồng báo cáo công việc hàng tuần của Nhân viên (User Journey 2)
1. **Điểm bắt đầu:** Người dùng (`Employee`) truy cập menu **Nhật ký công việc**.
2. **Hành động 1:** Hệ thống hiển thị tab **Nhật ký công việc** của tuần hiện tại. Người dùng click nút **Tạo mới**.
   * *Hệ thống chuyển sang:* Hộp thoại Form tạo mới xuất hiện.
3. **Hành động 2:** Người dùng chọn loại hoạt động.
   * *Nếu chọn "Dự án":* Chọn dự án tham gia -> Hệ thống tự điền Công nghệ, Giai đoạn, Kết quả dự án.
   * *Nếu chọn "Học tập / Hội thảo / Khác":* Chọn hoặc tạo mới Kế hoạch (Plan).
4. **Hành động 3:** Nhập các trường: Thời lượng (Effort), Mô tả công việc, Rủi ro, Đề xuất, Kế hoạch tuần tới -> Click **Lưu**.
   * *Hệ thống chuyển sang:* Lưu dữ liệu, tự động chạy tiến trình tổng hợp báo cáo tuần ở nền, đóng Modal và làm mới danh sách worklog.

### 2.3. Luồng Import dữ liệu hàng loạt của Quản trị viên (User Journey 3)
1. **Điểm bắt đầu:** Người dùng (`Manager`/Admin) truy cập chức năng **Đồng bộ hệ thống (Import Hub)**.
2. **Hành động 1:** Kéo thả file Excel (chứa 2 sheet Dự án và Worklog) -> Bấm **Phân tích**.
   * *Hệ thống chuyển sang:* Chạy thanh tiến trình Validate định dạng, trường bắt buộc (Level 1) và đối chiếu mã nhân sự, BU, AM (Level 2).
3. **Hành động 2 (Trường hợp lỗi):** Nếu có lỗi, hệ thống hiển thị bảng lỗi và nút **Tải báo cáo lỗi**. Người dùng tải file Excel lỗi về sửa.
4. **Hành động 3 (Trường hợp hợp lệ):** Nếu dữ liệu hợp lệ, hệ thống chuyển sang màn hình **Xem trước (Preview)** để người dùng kiểm tra số lượng dự án mới, dự án cập nhật, số dòng worklog.
5. **Hành động 4:** Click **Thực thi đồng bộ**.
   * *Hệ thống chuyển sang:* Chạy tiến trình lưu dữ liệu (Dự án -> Worklog -> Báo cáo tuần) theo từng cụm (batch) có throttling. Kết thúc hiển thị thông báo kết quả.
