# MA TRẬN PHÂN QUYỀN CHI TIẾT (PERMISSION MATRIX)
## Hệ thống CTIN-TSS – Status & Report Management
### Phiên bản: Reverse-Engineered từ Source Code v1.0

Tài liệu này đặc tả chi tiết cơ chế phân quyền, phạm vi truy cập dữ liệu và hành động của các tác nhân (Actors) đối với từng chức năng (Features) trong hệ thống CTIN-TSS, đảm bảo khớp chính xác 1:1 với logic thực tế trong mã nguồn.

---

## 1. CƠ CHẾ XÁC ĐỊNH VAI TRÒ ĐỘNG (DYNAMIC ROLE RESOLUTION)

Vai trò của người dùng được xác định động thông qua danh sách phòng ban **`LST_Departments`** (đồng bộ từ hệ thống danh bạ HRM gốc):

*   **Manager (Trưởng/Phó Trung tâm):** Email người dùng được cấu hình tại cột `Manager` hoặc `DeputyManager` của phòng ban gốc Trung tâm TVGP (mã bộ phận: **`TVGP`**).
*   **UnitManager (Trưởng/Phó Phòng ban con):** Email người dùng được cấu hình tại cột `Manager` hoặc `DeputyManager` của các phòng ban con trực thuộc bộ phận `TVGP` (ví dụ: các tổ/phòng chuyên môn).
*   **Employee (Nhân viên):** Toàn bộ nhân sự thuộc trung tâm hoặc phòng ban con không giữ vị trí Trưởng/Phó.

> **Lưu ý kỹ thuật:** Khi người dùng truy cập, hệ thống sẽ tự động đối chiếu email hiện tại với cache danh sách `LST_Departments` để xác định vai trò (`TSSRole.Manager`, `TSSRole.UnitManager`, hoặc `TSSRole.Employee`) và mã phòng ban quản lý (`deptCode`).

---

## 2. BẢNG MA TRẬN PHÂN QUYỀN TỔNG HỢP (SUMMARY MATRIX)

| Ký hiệu quyền hạn | Ý nghĩa |
|:---:|---|
| **✓** | Được phép thực hiện hành động |
| **✗** | Bị chặn hoàn toàn (Ẩn chức năng / Ném lỗi nghiệp vụ) |
| **Own** | Chỉ được phép thao tác đối với dữ liệu do chính mình tạo ra (Owner-based) |
| **Dept** | Chỉ được phép thao tác đối với dữ liệu thuộc phòng ban quản lý của mình |
| **Lead** | Chỉ được phép thao tác đối với dự án mà bản thân được gán làm Leader chính |

### Bảng phân quyền tổng hợp theo Actor:

| Phân hệ / Feature | Hành động | Manager | UnitManager | Employee | Nguồn Tham Chiếu Code |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **CAT – Danh mục** | Xem danh sách | **✓** | **✓** | **✗** | [CategoryService.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/categories/services/CategoryService.ts) |
| | Tạo mới / Sửa / Xóa | **✓** | **✗** | **✗** | |
| **PRJ – Dự án** | Xem danh sách dự án | Toàn bộ | **Dept** (Gồm dự án chéo có thành viên thuộc phòng) | **Own / Assigned** | [ProjectRepository.ts:L266-L298](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/repositories/ProjectRepository.ts#L266-L298) |
| | Thêm mới dự án | **✓** | **✓** | **✗** | [ProjectService.ts:L326-L331](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectService.ts#L326-L331) |
| | Chỉnh sửa dự án | **✓** | **Dept** | **Lead (Hạn chế)** | [ProjectService.ts:L300-L324](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectService.ts#L300-L324) |
| | Xóa dự án (Soft Delete) | **✓** | **Dept** (Chặn nếu có thành viên chéo phòng ban) | **✗** | [ProjectService.ts:L237-L264](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectService.ts#L237-L264) |
| | Đồng bộ / Liên kết APC | **✓** | **Dept (Chỉ xem)** | **Assigned (Chỉ xem)** | [ProjectService.ts:L258-L274](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectService.ts#L258-L274) |
| | Xuất Excel dự án | Toàn bộ | **Dept** | **Assigned** | [ProjectExportService.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectExportService.ts) |
| **REP – Nhật ký** | Ghi nhận nhật ký (Create)| **✓** | **✓** | **✓** | [WorklogService.ts:L123-L133](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/WorklogService.ts#L123-L133) |
| | Xem nhật ký tuần | Toàn bộ | **Dept** | **Own** | [WorklogService.ts:L50-L73](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/WorklogService.ts#L50-L73) |
| | Xem nhật ký năm | Toàn bộ | **Dept** | **Own** | [WorklogService.ts:L98-L117](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/WorklogService.ts#L98-L117) |
| | Sửa / Xóa Nhật ký | **Own** | **Own** | **Own** | [WorklogService.ts:L135-L170](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/WorklogService.ts#L135-L170) |
| | Xem Tab Báo cáo dự án | **✓** | **Dept** (Chỉ xem Worklog thành viên phòng mình nếu dự án chéo và không phải người tạo/Leader) | **✗** | [ListPage.tsx:L732-L746](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/pages/listPage/ListPage.tsx#L732-L746), [DetailPage.tsx:L966-L979](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/pages/detailPage/DetailPage.tsx#L966-L979) |
| | Xuất báo cáo tháng Excel| Toàn bộ | **Dept** | **✗** | [ExcelExportService.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/ExcelExportService.ts) |
| **PLN – Kế hoạch** | Xem / Thêm / Sửa / Xóa | **Own** | **Own** | **Own** | [PlanService.ts:L14-L42](file:///d:/CTIN-TSS/ctin-tss/src/features/plans/services/PlanService.ts#L14-L42) |
| **SYNC – Import Hub** | Upload file Excel | **✓** | **✗** | **✗** | [SyncExecutionService.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/systemSync/services/SyncExecutionService.ts) — `Tss.tsx` ẩn menu cho UnitManager |
| | Xuất sao lưu backup | **✓** | **✗** | **✗** | |
| **HOME – Dashboard** | Xem Dashboard tổng hợp| Toàn bộ | **Dept** | **✗** | [useHomePageVM.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/home/viewmodels/useHomePageVM.ts) |
| | Xem Dashboard cá nhân | **✓** | **✓** | **✓** | |
| **FB – Phản hồi & Logs** | Gửi ý kiến phản hồi | **✓** | **✓** | **✓** | [FeedbackButton.tsx](file:///d:/CTIN-TSS/ctin-tss/src/core/ui/FeedbackButton/FeedbackButton.tsx) |
| | Xem / Trích xuất logs | **✓** | **✓** | **✓** | [ActivityLogger.ts](file:///d:/CTIN-TSS/ctin-tss/src/core/services/ActivityLogger.ts) |

---

## 3. ĐẶC TẢ CHI TIẾT THEO TỪNG FEATURE

### 3.1. Feature CAT (Quản lý Danh mục)
*   **Quy tắc phân quyền:**
    *   Quyền cấu hình danh mục dùng chung (Thêm mới, sửa đổi, xóa bỏ) là quyền tối thượng của Trưởng/Phó Trung tâm (**Manager**).
    *   **UnitManager** (Trưởng/Phó phòng) chỉ được xem danh mục (Read-only) để liên kết vào các biểu mẫu tạo dự án.
    *   **Employee** bị ẩn hoàn toàn tab menu này trên thanh điều hướng hệ thống.

### 3.2. Feature PRJ (Quản lý Dự án)
*   **Quyền Xem Danh sách Dự án:**
    *   **Manager:** Xem toàn bộ dự án trong hệ thống.
    *   **UnitManager:** Xem được các dự án mà **Leader** hoặc **bất kỳ thành viên (Member)** nào thuộc phòng ban mà UnitManager đang quản lý (email có trong `lowerDeptEmails`), HOẶC các dự án mà bản thân UnitManager đó được gán trực tiếp làm Leader hoặc thành viên (`isAssigned`).
    *   **Employee:** Chỉ xem được các dự án mà mình được chỉ định là Leader (`leaderEmail`) hoặc thành viên dự án (`memberEmails`).
*   **Quyền Chỉnh sửa Dự án:**
    *   **Manager:** Được phép chỉnh sửa tất cả các dự án vào bất cứ lúc nào.
    *   **UnitManager:** Chỉ được phép chỉnh sửa dự án có **Leader thuộc phòng mình**, và dự án đó **chưa bị khóa** (Giai đoạn hoặc Kết quả hiện tại không có thuộc tính `isFinish = true`).
    *   **Employee:** Chỉ được chỉnh sửa dự án khi là **Leader chính** của dự án đó, dự án **chưa bị khóa** (`isFinish = false`), và tuyệt đối **không được phép thêm/bớt danh sách thành viên dự án** (`memberEmails`) khi lưu dữ liệu.
*   **Quyền Gán Thành viên & Người phụ trách (Leader/Members Picker):**
    *   **Manager:** Được phép gán bất kỳ nhân sự nào thuộc Trung tâm và các phòng ban con làm Leader hoặc Member. *Lưu ý:* Email của Manager bị lọc bỏ khỏi danh sách gán Thành viên (`memberOptions`) để tránh việc Manager tự gán mình thực hiện công việc dự án.
    *   **UnitManager:** Được phép gán bất kỳ nhân sự nào thuộc Trung tâm và các phòng ban con làm Leader hoặc Member. *Lưu ý:* Nếu UnitManager thay đổi Người phụ trách chính (Leader) sang phòng ban khác, dự án đó sẽ tự động mất quyền chỉnh sửa/xóa đối với UnitManager đó sau khi lưu.
    *   **Employee:** Bị khóa hoàn toàn chức năng gán Thành viên — `ProjectService.update()` phát hiện thay đổi `memberEmails` và throw error. Employee chỉ được thay đổi các trường thông tin cơ bản của dự án (khi đang là Leader), **không thể** thay đổi `memberEmails`.
*   **Quyền Xóa Dự án (Soft Delete):**
    *   **Manager:** Được phép xóa mềm bất kỳ dự án nào.
    *   **UnitManager:** Chỉ được xóa mềm dự án có **Leader thuộc phòng mình** và dự án **không chứa thành viên chéo phòng ban** (tất cả các thành viên trong dự án đều thuộc phòng ban quản lý của UnitManager). Nếu dự án chứa bất kỳ thành viên nào ngoài phòng ban quản lý (chéo phòng ban), UnitManager sẽ bị chặn xóa hoàn toàn (bất kể ai là người khởi tạo dự án).
    *   **Employee:** Bị chặn hoàn toàn quyền xóa.
*   **Quyền Khóa chỉnh sửa:**
    *   Khi dự án có Giai đoạn (`Milestone`) hoặc Trạng thái (`Status`) được đánh dấu là `isFinish = true` trong danh mục CAT, hệ thống tự động khóa quyền chỉnh sửa và xóa đối với **UnitManager** và **Employee**. Chỉ có **Manager** mới có quyền chỉnh sửa dự án đã hoàn thành/hủy bỏ.


### 3.3. Feature REP (Nhật ký & Báo cáo công việc)
*   **Quyền Tạo mới Nhật ký (Worklog):**
    *   **Tất cả các vai trò** (Manager, UnitManager, Employee) đều có quyền tự tạo Worklog cho bản thân.
    *   **Ràng buộc bộ lọc dữ liệu đầu vào (Áp dụng chung cho mọi Role):**
        *   **Dự án (Projects):** Người dùng chỉ được phép chọn và khai báo worklog cho những dự án mà bản thân trực tiếp tham gia với tư cách là **Leader** hoặc **Member** (được gán tại trường `Leader/EMail` hoặc `Members/EMail` của dự án). Kể cả Manager hay UnitManager cũng không thể ghi nhận worklog cho dự án mà họ không có tên trong danh sách nhân sự tham gia.
        *   **Kế hoạch (Plans):** Người dùng chỉ được phép chọn và khai báo worklog cho những kế hoạch do **chính mình tạo ra** (dựa trên email người tạo).

*   **Quyền Xem Nhật ký của nhân sự khác:**
    *   **Manager:** Được phép xem chi tiết worklog tuần và năm của toàn bộ nhân sự trong trung tâm để phục vụ mục đích kiểm soát hiệu suất.
    *   **UnitManager:** Chỉ xem được chi tiết worklog của các nhân sự thuộc phòng mình quản lý (`deptEmails`). Đối với Tab Báo cáo trong chi tiết dự án:
        * Nếu là **Leader** hoặc **người tạo (Author)** của dự án đó, UnitManager xem được toàn bộ worklog của dự án (gồm cả thành viên ngoài phòng).
        * Nếu **không phải Leader/người tạo**, UnitManager chỉ xem được worklog của các thành viên thuộc phòng ban quản lý của mình.
    *   **Employee:** Bị chặn hoàn toàn quyền xem worklog của đồng nghiệp khác, chỉ có thể xem báo cáo cá nhân của chính mình.
*   **Quyền Sửa / Xóa Nhật ký:**
    *   Áp dụng quy tắc bảo vệ dữ liệu cá nhân chặt chẽ: **Chỉ có chính chủ sở hữu của worklog mới được phép sửa hoặc xóa dòng nhật ký đó**. Kể cả **Manager** hay **UnitManager** cũng không thể can thiệp sửa/xóa trực tiếp worklog của nhân viên dưới quyền.
    *   *Ràng buộc kỹ thuật:* Khi cập nhật worklog, người dùng không được phép thay đổi tuần báo cáo (`week`) hoặc năm (`year`) để bảo toàn số liệu đã chốt.

### 3.4. Feature PLN (Quản lý Kế hoạch)
*   **Quy tắc phân quyền:**
    *   Module Kế hoạch (hoạt động phi dự án: Seminar, Học tập, Khác) áp dụng cơ chế **Owner-Based hoàn toàn**.
    *   Một bản ghi kế hoạch chỉ có thể được Xem, Sửa, hoặc Xóa bởi **chính người tạo ra kế hoạch đó** (dựa trên email người tạo `createdByEmail`).
    *   **Manager** hay **UnitManager** cũng không có quyền override để xem hoặc chỉnh sửa kế hoạch cá nhân của nhân sự khác thông qua module này.

### 3.5. Feature SYNC (Import Hub)
*   **Quy tắc phân quyền:**
    *   Chỉ **Manager** mới được phép truy cập vào giao diện Import Hub, thực thi tính năng tải lên tệp Excel để ghi đè/tạo mới hàng loạt dự án và worklog, hoặc sử dụng tính năng Export backup dữ liệu SharePoint.
    *   **UnitManager** bị ẩn menu Import Hub (`Tss.tsx` gọi `setHiddenSidebarItems(["systemSync"])` cho UnitManager).
    *   **Employee** bị ẩn hoàn toàn cả menu Danh mục lẫn Import Hub (`setHiddenSidebarItems(["categories", "systemSync"])`).

### 3.6. Feature HOME (Dashboard)
*   **Xem Dashboard tổng hợp (ManagerReportWidget):**
    *   Chỉ hiển thị cho **Manager** (dữ liệu toàn trung tâm) và **UnitManager** (dữ liệu của phòng ban quản lý).
    *   Cho phép xem biểu đồ phân bổ nhân sự, xem danh sách ý kiến tuần (Risks/Recommendations) và thực hiện các tính năng nâng cao (zoom, scroll, narrative highlight, copy Phụ lục 02 dạng TSV).
    *   **Employee** không được quyền truy cập vào widget này, chỉ xem Dashboard cá nhân.

### 3.7. Feature FB (Phản hồi & Ghi vết hoạt động)
*   **Quyền gửi phản hồi:**
    *   Mọi người dùng (Manager, UnitManager, Employee) đều có quyền mở Panel phản hồi từ nút FAB nổi, thực hiện chấm điểm sao, nhập ý kiến và đính kèm ảnh chụp màn hình gửi lên hệ thống.
*   **Quyền ghi vết tự động (Activity Logging):**
    *   Hệ thống chạy ngầm ghi nhận hoạt động duyệt web (tối đa 30 thao tác nhấp chuột, chuyển hướng trang, lỗi kỹ thuật) của **tất cả người dùng** và đính kèm tự động dưới dạng JSON khi gửi phản hồi.
    *   Hành vi này được thực thi hoàn toàn tự động ở phía client để phục vụ mục đích debug và chẩn đoán sự cố cho đội ngũ hỗ trợ kỹ thuật.

---

## 4. CÁC ĐIỂM NGHIỆP VỤ CẦN LƯU Ý KHI KIỂM THỬ (QA/UAT CHECKLIST)

1.  **Kiểm thử chéo quyền sửa dự án của Employee:**
    *   Tạo tài khoản thử nghiệm vai trò Employee. Gán Employee đó làm Leader dự án A, và làm Member dự án B.
    *   *Kết quả mong đợi:* Employee có thể sửa các thông tin cơ bản của dự án A (ngoại trừ danh sách thành viên), không được sửa bất kỳ thông tin nào của dự án B.
2.  **Kiểm thử khóa dự án hoàn thành:**
    *   Đặt một dự án ở trạng thái Giai đoạn hoàn thành (`isFinish = true`).
    *   Đăng nhập bằng tài khoản UnitManager (quản lý Leader của dự án đó).
    *   *Kết quả mong đợi:* Hệ thống chặn sửa, nút sửa bị disable hoặc ném lỗi khi cố tình lưu dữ liệu. Đăng nhập bằng Manager thì vẫn lưu thành công.
3.  **Kiểm thử bảo vệ Worklog:**
    *   Đăng nhập bằng UnitManager, cố gắng gọi API hoặc tìm cách sửa/xóa một dòng worklog của nhân viên thuộc phòng mình quản lý.
    *   *Kết quả mong đợi:* Hệ thống chặn hành động sửa/xóa với thông báo "Bạn không có quyền cập nhật worklog này".
4.  **Kiểm thử gửi Phản hồi & Logs:**
    *   Click vào FAB Phản hồi ở góc dưới màn hình, chọn 5 sao, nhập nội dung thử nghiệm và đính kèm 1 file ảnh. Click gửi thành công.
    *   *Kết quả mong đợi:* Kiểm tra danh sách `LST_Feedbacks` trên SharePoint site Cổng thông tin doanh nghiệp, xác nhận có 1 bản ghi mới tạo với: `Title` chứa nội dung cắt ngắn, `AppName` là "TSS", đính kèm file ảnh, và trường `Logs` chứa cấu trúc JSON lưu vết 30 hoạt động gần nhất (clicks, error logs, navigation).
