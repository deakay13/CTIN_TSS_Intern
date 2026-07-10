# ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)
## Hệ thống CTIN-SRM – Status & Report Management
### Phiên bản: Reverse-Engineered từ Source Code v1.0

---

> **Mục đích tài liệu:** Tài liệu này được dịch ngược từ mã nguồn thực tế tại [`src/`](file:///d:/CTIN-SRM/ctin-srm/src), mô tả đầy đủ các yêu cầu chức năng, quy tắc nghiệp vụ, luồng xử lý và từ điển dữ liệu của hệ thống SRM theo chuẩn tài liệu BA.

---

## MỤC LỤC

1. [Tổng quan hệ thống & Actors](#1-tổng-quan-hệ-thống--actors)
2. [Feature CAT – Quản lý Danh mục](#2-feature-cat--quản-lý-danh-mục)
3. [Feature PRJ – Quản lý Dự án](#3-feature-prj--quản-lý-dự-án)
4. [Feature REP – Nhật ký công việc & Báo cáo tuần](#4-feature-rep--nhật-ký-công-việc--báo-cáo-tuần)
5. [Feature PLN – Quản lý Kế hoạch](#5-feature-pln--quản-lý-kế-hoạch)
6. [Feature SYNC – Đồng bộ hệ thống (Import Hub)](#6-feature-sync--đồng-bộ-hệ-thống-import-hub)
7. [Từ điển dữ liệu (Data Dictionary)](#7-từ-điển-dữ-liệu-data-dictionary)
8. [Feature HOME – Tổng quan & Báo cáo Dashboard](#8-feature-home--tổng-quan--báo-cáo-dashboard)

---

## 1. TỔNG QUAN HỆ THỐNG & ACTORS

### 1.1. Mô tả hệ thống

Hệ thống **CTIN-SRM (Status & Report Management)** là một ứng dụng SPFx WebPart chạy trên nền tảng SharePoint Online, được xây dựng để:
- Quản lý thông tin dự án nội bộ của Trung tâm Tư vấn Giải pháp (Dept: `TVGP`).
- Cho phép nhân viên ghi nhận nhật ký công việc hàng tuần (Worklog).
- Tổng hợp dữ liệu thành báo cáo tuần, báo cáo tháng, hỗ trợ xuất file Excel.
- Đồng bộ mã dự án với hệ thống APC (Project Management System) tập trung.
- Hỗ trợ Admin import dữ liệu hàng loạt từ file Excel (Import Hub).

### 1.2. Danh sách Actors và Ma trận phân quyền

| Vai trò | Mã hệ thống | Điều kiện xác định |
|---|---|---|
| **Trưởng/Phó Trung tâm** | `Manager` | Là Trưởng hoặc Phó phòng của bộ phận trung tâm (mã dept: `TVGP`) |
| **Trưởng/Phó Phòng ban** | `UnitManager` | Là Trưởng hoặc Phó của các phòng ban con trực thuộc `TVGP` |
| **Nhân viên** | `Employee` | Thành viên thuộc trung tâm `TVGP` hoặc các phòng ban con |
| **Hệ thống** | `System` | Tác vụ nền tự động (tổng hợp báo cáo, chuẩn hóa mã dự án) |

### 1.3. Ma trận phạm vi xem dữ liệu (Scope)

| Vai trò | Phạm vi xem dự án | Phạm vi xem worklog/báo cáo |
|---|---|---|
| **Manager** | Toàn bộ dự án trong trung tâm (`center`) | Toàn bộ nhân viên trong trung tâm (`center`) |
| **UnitManager** | Dự án có Leader hoặc bất kỳ thành viên (Member) nào thuộc phòng quản lý (`department`) | Nhân viên trong phòng quản lý (`department`) |
| **Employee** | Dự án được phân công tham gia (`assigned`) | Chỉ của bản thân (`own`) |

> **Lưu ý kỹ thuật:** Việc xác định vai trò được thực hiện động tại [`DepartmentRepository`](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/DepartmentRepository.ts) bằng cách kiểm tra vị trí trong danh sách `LST_Departments`.

---

## 2. FEATURE CAT – QUẢN LÝ DANH MỤC

**Nguồn tham chiếu code:** [`src/features/categories/`](file:///d:/CTIN-SRM/ctin-srm/src/features/categories/)

### 2.1. Mô tả chức năng

Module quản lý các danh mục dùng chung (lookup data) cho toàn hệ thống. Danh mục được phân thành **4 nhóm cố định**:

| Nhóm (Group) | Mô tả | Sử dụng tại |
|---|---|---|
| **Giai đoạn** | Cột mốc/giai đoạn của dự án hoặc công việc | PRJ, REP, PLN |
| **Kết quả dự án** | Trạng thái/kết quả hiện tại của dự án | PRJ, REP, PLN |
| **Công nghệ** | Lĩnh vực/công nghệ liên quan | PRJ, REP |
| **Phạm vi công việc** | Mã nhóm công việc (VD: KS, GP, BC...) | REP |

> **Danh sách SharePoint:** `LST_CategoryProject`  
> **Quyền quản lý:** Chỉ `Manager` mới được quyền CRUD danh mục. `UnitManager` chỉ có quyền xem (Read-only) và tìm kiếm danh mục. `Employee` không có quyền truy cập CAT.

### 2.2. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| CAT-FR-01 | Xem danh sách danh mục, có thể lọc theo nhóm | Manager, UnitManager |
| CAT-FR-02 | Tạo mới một mục danh mục trong một nhóm | Manager |
| CAT-FR-03 | Chỉnh sửa thông tin danh mục | Manager |
| CAT-FR-04 | Xoá danh mục và tự động dọn dẹp liên kết | Manager |
| CAT-FR-05 | Hệ thống hiển thị xác nhận trước khi xoá | System |
| CAT-FR-06 | Hệ thống tự động gỡ liên kết danh mục khỏi Dự án, Kế hoạch và Worklog khi xoá | System |

### 2.3. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| CAT-BR-01 | Tên danh mục (`Title`) là bắt buộc, miêu tả (`Description`) và nhóm (`Group`) là bắt buộc, tên không được trùng trong cùng một nhóm |
| CAT-BR-02 | Mỗi nhóm danh mục có thể đánh dấu mục nào là `IsStart` (điểm bắt đầu) và `IsFinish` (điểm kết thúc) |
| CAT-BR-03 | Khi xoá danh mục: Hệ thống tự động cập nhật tất cả Dự án có liên kết đến danh mục đó (gỡ trường `MilestoneId`, `ProgressId`, `StatusId`, `TechnologiesId`), đồng thời ghi nhận sự kiện lịch sử "Cập nhật tự động do thay đổi danh mục" vào lịch sử dự án |
| CAT-BR-04 | Khi xoá danh mục: Hệ thống tự động cập nhật tất cả Worklog có liên kết đến danh mục đó, chuyển các trường tương ứng về `null` |
| CAT-BR-05 | Khi xoá danh mục: Hệ thống tự động cập nhật tất cả Kế hoạch (`LST_Plan`) có liên kết đến danh mục đó, chuyển các trường tương ứng về `null` |
| CAT-BR-06 | Quyền CRUD danh mục chỉ dành cho Trưởng/Phó trung tâm (`Manager`). Trưởng/Phó phòng (`UnitManager`) chỉ có quyền xem và tìm kiếm danh mục thô. Nhân viên (`Employee`) bị ẩn menu này |

### 2.4. Luồng nghiệp vụ

```mermaid
flowchart TD
    A[Vào trang Danh mục] --> B[Xem danh sách theo nhóm]
    B --> C{Thao tác}
    C -->|Tạo mới| D[Nhập Tên & Mô tả & Nhóm]
    D --> E{Validate: Tên bắt buộc, không trùng trong nhóm}
    E -->|Lỗi| F[Hiện thông báo lỗi]
    E -->|OK| G[Lưu vào LST_CategoryProject]
    C -->|Sửa| H[Mở form chỉnh sửa]
    H --> E
    C -->|Xoá| I[Hiện dialog xác nhận]
    I -->|Huỷ| B
    I -->|Xác nhận| J[Xoá danh mục]
    J --> K[Hệ thống tự động gỡ liên kết khỏi Dự án]
    J --> L[Hệ thống tự động gỡ liên kết khỏi Worklog]
    K --> M[Ghi lịch sử thay đổi vào từng Dự án bị ảnh hưởng]
    L --> N[Cập nhật Worklog bị ảnh hưởng]
```

---

## 3. FEATURE PRJ – QUẢN LÝ DỰ ÁN

**Nguồn tham chiếu code:** [`src/features/projects/`](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/)

### 3.1. Mô tả chức năng

Module quản lý thông tin dự án nội bộ. Bao gồm:
- CRUD dự án với phân quyền theo vai trò.
- Tự động sinh mã dự án nội bộ (Internal Code).
- Theo dõi lịch sử thay đổi chi tiết.
- Liên kết và đồng bộ mã dự án chính thức với hệ thống APC.

> **Danh sách SharePoint:** `LST_Projects` (được cấu hình qua biến môi trường `ENV_PROJECT_DETAIL_LIST_PREFIX`)

### 3.2. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| PRJ-FR-01 | Xem danh sách dự án theo phạm vi truy cập | Manager, UnitManager, Employee |
| PRJ-FR-02 | Tìm kiếm dự án theo từ khoá | Manager, UnitManager, Employee |
| PRJ-FR-03 | Xem chi tiết dự án và lịch sử thay đổi | Manager, UnitManager, Employee |
| PRJ-FR-04 | Tạo mới dự án (kèm sinh mã nội bộ tự động) | Manager, UnitManager |
| PRJ-FR-05 | Chỉnh sửa thông tin dự án | Manager, UnitManager, Employee (Leader) |
| PRJ-FR-06 | Xoá dự án (soft delete – đánh dấu `IsDeleted = true`) | Manager, UnitManager |
| PRJ-FR-07 | Quản lý thành viên dự án (Leader & Members) | Manager, UnitManager |
| PRJ-FR-08 | Bật theo dõi đồng bộ với dự án APC | Manager |
| PRJ-FR-09 | Xem timeline trạng thái đồng bộ APC | Manager, UnitManager, Employee |
| PRJ-FR-10 | Hệ thống tự động chuẩn hóa mã dự án khi APC cấp mã chính thức | System |
| PRJ-FR-11 | Hệ thống kiểm tra hợp lệ trước khi lưu | System |
| PRJ-FR-12 | Hệ thống hiển thị lỗi chi tiết khi dữ liệu không hợp lệ | System |
| PRJ-FR-13 | Xem Tab Báo cáo trong Side Panel chi tiết dự án theo phân quyền truy cập | Manager, UnitManager |
| PRJ-FR-14 | Xuất danh sách dự án hiện tại ra file Excel tiêu chuẩn | Manager, UnitManager, Employee |
| PRJ-FR-15 | Xuất Ma trận Phân bổ Nỗ lực Dự án (Project-Effort Matrix) ra file Excel | Manager, UnitManager, Employee |
| PRJ-FR-16 | Xuất Nhật ký Công việc Chi tiết của dự án ra file Excel | Manager, UnitManager, Employee |

### 3.3. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| PRJ-BR-01 | **Tên dự án** (`ProjectName`) là bắt buộc |
| PRJ-BR-02 | **Công nghệ** (`Technologies`) là bắt buộc – chọn ít nhất 1 mục từ nhóm danh mục "Công nghệ" |
| PRJ-BR-03 | **Người phụ trách** (`Leader`) là bắt buộc |
| PRJ-BR-04 | **Account Manager** (`AM`) là bắt buộc – nhập dưới dạng email |
| PRJ-BR-05 | **Khách hàng** (`Customer`) là bắt buộc |
| PRJ-BR-06 | **Giai đoạn** (`Milestone`) là bắt buộc |
| PRJ-BR-07 | **Kết quả dự án** (`Status`) là bắt buộc |
| PRJ-BR-08 | **Phân quyền tạo:** Chỉ `Manager` và `UnitManager` được tạo dự án; `Employee` chỉ đọc |
| PRJ-BR-09 | **Phân quyền sửa:** <br>• `Manager` được sửa mọi dự án.<br>• `UnitManager` chỉ được sửa dự án có **Leader** thuộc phòng quản lý của mình.<br>• `Employee` chỉ được sửa dự án do chính mình làm **Leader** và không được sửa đổi danh sách thành viên dự án. |
| PRJ-BR-10 | **Xoá mềm (Soft Delete):** Dự án bị xoá chỉ bị đánh dấu `IsDeleted = true`. Đối với **UnitManager**, chỉ được xóa mềm dự án có **Leader thuộc phòng mình** và dự án **không chứa thành viên chéo phòng ban** (tất cả thành viên trong dự án đều thuộc phòng ban quản lý của họ). Nếu dự án có bất kỳ thành viên nào ngoài phòng ban quản lý (chéo phòng ban), UnitManager sẽ bị chặn xóa hoàn toàn (bất kể ai là người khởi tạo dự án). Dữ liệu worklog liên quan KHÔNG bị xoá để bảo đảm tính nhất quán của dữ liệu báo cáo lịch sử. |
| PRJ-BR-11 | **Mã nội bộ tự động:** Khi tạo hoặc khi thay đổi BU/AM, hệ thống tự sinh mã mới theo công thức `[BU][AM][YY][NNN]` (VD: `GPAM26954`) |
| PRJ-BR-12 | **Chống trùng mã nội bộ:** Thuật toán thử ngẫu nhiên 30 lần; nếu không tìm được mã mới, quét tuần tự từ 001–999 |
| PRJ-BR-13 | **Mã nội bộ được cập nhật** khi BU hoặc AM của dự án thay đổi |
| PRJ-BR-14 | **Khóa chỉnh sửa dự án đã hoàn thành:** Khi dự án có Giai đoạn (`Milestone`) hoặc Trạng thái (`Status`) được đánh dấu là `isFinish = true` trong danh mục, dự án sẽ bị khóa chỉnh sửa đối với tất cả người dùng, ngoại trừ `Manager`. |
| PRJ-BR-15 | **Cơ chế retry sinh mã và chống tranh chấp:** Quá trình tạo mới dự án có cơ chế retry tối đa 3 lần với delay ngẫu nhiên (jitter) từ 500ms - 1500ms để giải quyết các tranh chấp mã nội bộ khi xảy ra ghi nhận đồng thời. |
| PRJ-BR-16 | **Phân quyền dữ liệu Tab Báo cáo dự án:** <br>• `Manager`, **Leader** hoặc **người tạo (Author)** của dự án xem được toàn bộ worklogs của dự án.<br>• `UnitManager` không phải Leader/người tạo của dự án đó chỉ xem được worklogs của những nhân sự thuộc phòng ban mình quản lý. |
| PRJ-BR-17 | **Quy tắc xuất Ma trận Nỗ lực (Project-Effort Matrix):** Bảng Excel xuất ra được gộp ô dọc cho từng nhân viên đóng góp, các cột tuần là động (cột Tuần 1 - 52), tính tổng công đóng góp và lấy các ý kiến rủi ro, đề xuất, kế hoạch tiếp theo từ tuần báo cáo mới nhất của nhân sự đó. |

### 3.4. Thuật toán sinh mã dự án nội bộ

**Cấu trúc mã:** `[BU][AM][YY][NNN]`

| Thành phần | Mô tả | Ví dụ |
|---|---|---|
| `[BU]` | Mã Business Unit (viết hoa, bỏ dấu, bỏ khoảng trắng) | `GP` |
| `[AM]` | Tiền tố email AM (phần trước @, viết hoa, tối đa 10 ký tự) | `AM` hoặc `NGUYENVANA` |
| `[YY]` | 2 chữ số cuối của năm hiện tại | `26` |
| `[NNN]` | 3 chữ số thứ tự, bắt đầu từ `001` | `954` |

**Thuật toán (tham chiếu: [`ProjectService.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/services/ProjectService.ts#L107-L138)):**
1. Tải danh sách tất cả mã đang hoạt động từ `LST_Projects` (filter `IsDeleted ne 1`).
2. Thử sinh ngẫu nhiên `NNN` tối đa **30 lần**.
3. Nếu sau 30 lần đều trùng, quét **tuần tự từ 001 → 999** để tìm số trống đầu tiên.
4. Nếu cả 999 số đều bị dùng → ném lỗi nghiệp vụ.
5. Toàn bộ quá trình tạo dự án có **cơ chế retry 3 lần** với jitter ngẫu nhiên 500ms–1500ms để xử lý xung đột đồng thời.

### 3.5. Luồng đồng bộ mã dự án APC

```mermaid
stateDiagram-v2
    [*] --> Draft: Tạo dự án mới (Sinh mã nội bộ tạm thời)
    Draft --> Submitted: Bật theo dõi & Liên kết mã dự án APC
    Submitted --> PendingBUApproval: AM khởi tạo trên APC, chờ BU duyệt
    PendingBUApproval --> PendingBODApproval: BU duyệt, chờ Ban Giám Đốc
    PendingBODApproval --> Approved: Ban Giám Đốc phê duyệt, cấp mã chính thức
    Approved --> Normalized: Hệ thống tự động cập nhật mã chính thức vào SRM
    Normalized --> [*]
```

**Cơ chế chuẩn hóa tự động (Background Normalization):**
- Khi tải danh sách dự án, hệ thống kiểm tra trạng thái của từng `syncReference` trên bảng `LST_ProjectCode_[Năm]` của APC.
- Nếu phát hiện mã đã được cấp chính thức (`Approved`), hệ thống **tự động cập nhật** trường `ProjectCode` trong nền mà không cần người dùng thao tác.
- Tên dự án cũng được đồng bộ từ APC nếu có thay đổi.

### 3.6. Phân vùng danh sách APC theo Năm & BU

Để tránh giới hạn hiển thị 5.000 phần tử của SharePoint, hệ thống APC sử dụng danh sách phân vùng:
- **Thông tin chi tiết dự án:** `LST_Projects_[Năm]_[BU]` (VD: `LST_Projects_2026_GP`)
- **Bảng trạng thái mã dự án:** `LST_ProjectCode_[Năm]` (VD: `LST_ProjectCode_2026`)

### 3.7. Theo dõi lịch sử thay đổi dự án

Mỗi lần dự án được tạo/sửa/xoá/bật theo dõi, hệ thống ghi một sự kiện vào trường `Histories` (lưu dưới dạng JSON string) gồm:

| Trường | Kiểu | Mô tả |
|---|---|---|
| `action` | string | Tên hành động (VD: "Tạo mới dự án", "Cập nhật thông tin dự án", "Bật theo dõi mã Công Ty") |
| `timestamp` | string (ISO) | Thời điểm thực hiện |
| `actorName` | string | Tên người thực hiện |
| `actorEmail` | string | Email người thực hiện |
| `details` | string (tuỳ chọn) | Chi tiết thay đổi (VD: "• Tên dự án: X ➔ Y") |

**Danh sách hành động hệ thống ghi nhận:**
- `Tạo mới dự án`
- `Cập nhật thông tin dự án` / `Cập nhật tiến độ dự án` / `Cập nhật nhân sự dự án`
- `Xoá dự án`
- `Bật theo dõi mã Công Ty` / `Chọn lại dự án APC theo dõi`
- `Cập nhật tự động do thay đổi danh mục`

### 3.8. Đặc tả Tab Báo cáo trong Side Panel chi tiết dự án
Chức năng này giúp Lãnh đạo xem chi tiết quá trình ghi nhận nhật ký của nhân sự trong dự án hiện hành:
* **Phân quyền truy cập dữ liệu:**
  * `Manager`, **Leader** dự án hoặc **người tạo (Author)** dự án xem được toàn bộ worklog.
  * `UnitManager` không phải Leader/người tạo của dự án đó chỉ xem được worklog của những nhân sự thuộc phòng ban mình quản lý.
* **Giao diện & Logic:**
  * Gộp nhóm worklog theo tuần (`WeekGroup`).
  * Tự động cuộn đến tuần báo cáo hiện tại và highlight.
  * Hiển thị số lượng rủi ro/khó khăn ghi nhận (`riskCount`) và số lượng nhân sự đã báo cáo (`reporterCount`).
  * Mỗi thẻ worklog (`WorklogCard`) chứa: Ngày giờ cập nhật, effort, giai đoạn, kết quả, phạm vi, mô tả chi tiết, phần rủi ro/khó khăn (highlight đỏ), đề xuất (highlight xanh) và kế hoạch tuần tiếp theo.

### 3.9. Chức năng Xuất Excel dự án (ProjectExportService)
Cung cấp 3 định dạng xuất Excel trong modal tùy chọn (`ExportOptionsModal`), hỗ trợ lọc theo một nhân sự cụ thể và tự động áp dụng bộ lọc kỳ báo cáo hiện tại:
1. **Danh sách Dự án Tiêu chuẩn (`exportProjects`):** Xuất bảng danh sách dự án kèm thông tin chung (STT, Mã dự án, Tên dự án, Mô tả, Bắt đầu, Giai đoạn, Kết quả, Ngân sách, Khách hàng, BU, AM, Phụ trách, Thành viên).
2. **Ma trận Phân bổ Nỗ lực Dự án (`exportProjectEffortMatrix`):**
   * Định dạng gộp ô dọc (Vertical Merged Layout) cho các cột metadata từ 1 - 14.
   * Các cột động biểu thị nỗ lực (effort) và phạm vi của nhân sự theo từng tuần trong kỳ báo cáo (từ Tuần 1 đến Tuần 52).
   * Cột Tổng cộng nỗ lực trong kỳ.
   * Các cột ghi chú cuối bảng (Kế hoạch tiếp theo, Rủi ro, Kiến nghị) lấy từ worklog tuần mới nhất của nhân sự đó.
3. **Nhật ký Công việc Chi tiết (`exportDetailedWorklogs`):** Xuất toàn bộ các bản ghi worklog chi tiết của các dự án đang được lọc, sắp xếp theo thời gian sửa đổi giảm dần.

---

## 4. FEATURE REP – NHẬT KÝ CÔNG VIỆC & BÁO CÁO TUẦN

**Nguồn tham chiếu code:** [`src/features/reports/`](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/)

### 4.1. Mô tả chức năng

Module cho phép nhân viên ghi nhận nhật ký công việc hàng tuần (Worklog) và xem báo cáo tổng hợp theo tuần. Hệ thống tự động tổng hợp dữ liệu worklog thành báo cáo tuần (`LST_Reports`) sau mỗi lần tạo/sửa/xoá worklog.

> **Danh sách SharePoint:** `LST_WorkLog` (Worklog), `LST_Reports` (Báo cáo tuần)

### 4.2. Loại hoạt động (Activity Type)

| Giá trị | Nhãn UI | Mô tả |
|---|---|---|
| `Project` | Dự án | Công việc liên quan đến một dự án cụ thể |
| `Learning` | Học tập | Hoạt động học tập/đào tạo |
| `Seminar` | Hội thảo | Tham gia hội thảo/workshop |
| `Other` | Khác | Các công việc khác |

### 4.3. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| REP-FR-01 | Xem danh sách worklog theo tuần và phạm vi truy cập | Employee, UnitManager, Manager |
| REP-FR-02 | Tìm kiếm worklog theo từ khoá | Employee, UnitManager, Manager |
| REP-FR-03 | Lọc worklog theo nhóm: Loại hoạt động, Dự án, Giai đoạn, Kết quả, Phạm vi, Nhân viên | Employee, UnitManager, Manager |
| REP-FR-04 | Tạo mới worklog cho tuần hiện tại hoặc tuần quá khứ | Employee |
| REP-FR-05 | Chỉnh sửa worklog của bản thân (không thể đổi tuần) | Employee |
| REP-FR-06 | Xoá worklog của bản thân | Employee |
| REP-FR-07 | Hiển thị form phù hợp theo loại hoạt động đã chọn | System |
| REP-FR-08 | Khi loại hoạt động là **Dự án**: Chọn dự án, hệ thống tự điền Công nghệ & Giai đoạn & Kết quả từ dự án | System |
| REP-FR-09 | Khi loại hoạt động **không phải Dự án**: Yêu cầu chọn Kế hoạch (PLN) | Employee |
| REP-FR-10 | Hệ thống tự động tổng hợp báo cáo tuần sau mỗi thao tác CRUD worklog | System |
| REP-FR-11 | Xem danh sách báo cáo tuần (tổng hợp) theo phạm vi | UnitManager, Manager |
| REP-FR-12 | Xuất báo cáo tháng ra file Excel (có kèm biểu đồ) | Manager |
| REP-FR-13 | Xem báo cáo Dashboard (tổng hợp dữ liệu tháng) | Manager, UnitManager |

### 4.4. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| REP-BR-01 | **Tuần** (`Week`) và **Năm** (`Year`) là bắt buộc |
| REP-BR-02 | **Loại hoạt động** (`ActivityType`) là bắt buộc, chỉ gồm: `Project`, `Learning`, `Seminar`, `Other`. |
| REP-BR-03 | Nếu loại hoạt động là `Project`, trường **Dự án** (`ProjectId`) là bắt buộc. Hệ thống tự động điền Công nghệ, Giai đoạn, Kết quả từ Dự án. |
| REP-BR-04 | Nếu loại hoạt động **không phải** `Project`, trường **Kế hoạch** (`PlanId`) và **Ngày kết thúc kế hoạch** (`EndDate`) là bắt buộc. |
| REP-BR-05 | **Công nghệ** (`CategoryIds`), **Giai đoạn** (`PhaseId`) và **Kết quả** (`StatusId`) là bắt buộc với mọi loại worklog. |
| REP-BR-06 | Nếu loại hoạt động là `Project`, **Phạm vi công việc** (`WorklogScopeId`) và **Tiến độ hiện tại** (`CurrentProgress` - dạng text mô tả) là bắt buộc. |
| REP-BR-07 | **Thời lượng** (`Effort`) là bắt buộc, phải nằm trong khoảng **0.5 đến 7.0 ngày** và phải là bội số của **0.5 ngày** (Ví dụ: 0.5, 1.0, 1.5, 2.0...). |
| REP-BR-08 | **Mô tả công việc** (`Description` - chi tiết công việc trong tuần) là bắt buộc. |
| REP-BR-09 | **Phân quyền tạo:** Chỉ nhân sự thuộc Trung tâm `TVGP` (kiểm tra qua `isMemberOfCenter` trong HRM) mới được quyền tạo worklog. |
| REP-BR-10 | **Phân quyền sửa/xoá:** Chỉ chủ sở hữu (owner) của worklog mới được sửa hoặc xoá worklog của mình. Không thể thay đổi tuần báo cáo khi cập nhật worklog. |
| REP-BR-11 | **Tự động tổng hợp tuần:** Khi thêm, sửa hoặc xoá worklog, hệ thống tự động chạy tác vụ ngầm tính toán lại và cập nhật (Upsert) bản ghi tuần tương ứng trên `LST_Reports`. Bản ghi này được làm giàu thông tin breakdown effort cho từng loại hoạt động (`projectEffort`, `learningEffort`, `seminarEffort`, `otherEffort`). |
| REP-BR-12 | **Cơ chế hàng đợi Concurrency Lock:** Để tránh Race Condition trên `LST_Reports` khi có nhiều yêu cầu cập nhật đồng thời, hệ thống sử dụng hàng đợi `aggregateLocks` (Map của Promise) để tuần tự hoá tiến trình tổng hợp cho từng cặp `[Week]-[Year]-[Email]`. |
| REP-BR-13 | **Quy tắc xuất báo cáo tháng Excel:** <br>• Tạo file Excel 3 tab: `BÁO CÁO`, `Nhân sự TX-Năm` (tháng so sánh 1), `Nhân sự TY-Năm` (tháng so sánh 2).<br>• Chèn 4 biểu đồ vẽ động dạng base64: Trạng thái dự án, phân bổ BU, phân bổ nhân sự tháng 1, phân bổ nhân sự tháng 2.<br>• Tính chỉ tiêu ngày công tiêu chuẩn bằng cách loại bỏ các ngày Thứ Bảy và Chủ Nhật trong tháng. |


### 4.5. Luồng tạo nhật ký công việc

```mermaid
flowchart TD
    A[Employee vào trang Nhật ký] --> B[Chọn tuần]
    B --> C[Chọn loại hoạt động]
    C -->|Project| D[Chọn Dự án]
    D --> E[Hệ thống tự điền: Công nghệ, Giai đoạn, Kết quả từ dự án]
    E --> F[Nhập Phạm vi công việc, Tiến độ hiện tại]
    C -->|Learning/Seminar/Other| G[Chọn hoặc tạo Kế hoạch]
    G --> H[Nhập Ngày kết thúc kế hoạch]
    F --> I[Nhập Thời lượng, Mô tả công việc, Kế hoạch tiếp theo, Rủi ro, Đề xuất]
    H --> I
    I --> J{Validate}
    J -->|Lỗi| K[Hiện danh sách lỗi]
    J -->|OK| L[Lưu vào LST_WorkLog]
    L --> M[System tự động tổng hợp báo cáo tuần trong nền]
    M --> N[Cập nhật hoặc tạo mới record trong LST_Reports]
```

### 4.6. Luồng tổng hợp báo cáo tuần (System Auto-Aggregate)

Sau mỗi lần **tạo / sửa / xoá** worklog, hệ thống chạy tổng hợp theo cặp `[Week]-[Year]-[Email]`:

1. Lấy toàn bộ worklog của nhân viên trong tuần đó.
2. Đếm số lượng theo từng loại hoạt động (`projectCount`, `learningCount`, `seminarCount`, `otherCount`).
3. Tính tổng thời lượng (`totalEffort`).
4. Thực hiện **Upsert** (tạo mới hoặc cập nhật) vào `LST_Reports`.

### 4.7. Báo cáo tháng & Xuất Excel

Tính năng xuất báo cáo tháng được thực hiện bởi [`ExcelExportService`](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/services/ExcelExportService.ts), tạo file Excel với **3 tab**:

| Tab | Nội dung |
|---|---|
| **BÁO CÁO** | Thông tin hành chính + Bảng tổng hợp kết quả dự án + Biểu đồ cột (trạng thái dự án) + Biểu đồ tròn (phân bổ BU) + Báo cáo chi tiết công tác nghiên cứu |
| **Nhân sự T[X]-[Năm]** | Thống kê chi tiết chỉ tiêu công và effort thực tế của từng nhân viên – Tháng so sánh 1 |
| **Nhân sự T[Y]-[Năm]** | Thống kê chi tiết chỉ tiêu công và effort thực tế của từng nhân viên – Tháng so sánh 2 |

**Thuật toán ngày công tiêu chuẩn:** Số ngày làm việc trong tháng = số ngày loại bỏ Thứ Bảy và Chủ Nhật.

---

## 5. FEATURE PLN – QUẢN LÝ KẾ HOẠCH

**Nguồn tham chiếu code:** [`src/features/plans/`](file:///d:/CTIN-SRM/ctin-srm/src/features/plans/)

### 5.1. Mô tả chức năng

Module cho phép nhân viên quản lý các kế hoạch công tác cho các hoạt động **không phải Dự án** (Học tập, Hội thảo, Khác). Kế hoạch được liên kết với worklog.

> **Danh sách SharePoint:** `LST_Plan`

### 5.2. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| PLN-FR-01 | Xem danh sách kế hoạch của bản thân | Employee, UnitManager, Manager |
| PLN-FR-02 | Tạo mới kế hoạch | Employee, UnitManager, Manager |
| PLN-FR-03 | Chỉnh sửa kế hoạch của bản thân | Employee, UnitManager, Manager |
| PLN-FR-04 | Xoá kế hoạch | Employee, UnitManager, Manager |
| PLN-FR-05 | Hệ thống ghi lịch sử thay đổi kế hoạch | System |
| PLN-FR-06 | Hệ thống tự động dọn dẹp liên kết kế hoạch khi danh mục bị xoá | System |

### 5.3. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| PLN-BR-01 | **Trường bắt buộc khi Tạo/Sửa Kế hoạch:** Tiêu đề (`Title`), loại hoạt động (`ActivityType`), nội dung (`Content`), công nghệ (`CategoryId`), giai đoạn (`ProgressId`), kết quả (`StatusId`) và ngày kết thúc (`EndDate`) là các trường bắt buộc. |
| PLN-BR-02 | **Loại hoạt động** chỉ bao gồm: `Learning`, `Seminar`, `Other` (không được chọn loại `Project`). |
| PLN-BR-03 | **Phân quyền truy cập và chỉnh sửa:** Chỉ chủ sở hữu kế hoạch (người tạo ra kế hoạch - `createdByEmail`) mới được quyền xem chi tiết, chỉnh sửa hoặc xoá kế hoạch đó. |
| PLN-BR-04 | Lịch sử thay đổi kế hoạch được hệ thống tự động theo dõi, phát hiện thay đổi và ghi nhận dưới dạng JSON trong trường `Histories` bao gồm các trường: Tiêu đề, Nội dung, Loại hoạt động, Công nghệ, Giai đoạn, Kết quả, Ngày kết thúc. |
| PLN-BR-05 | Khi danh mục liên kết bị xoá: Hệ thống tự động gỡ trường `CategoryId`, `ProgressId`, `StatusId` khỏi kế hoạch, chuyển các trường này về `null`. |

### 5.4. Các trường thay đổi được ghi nhận vào lịch sử

Khi cập nhật kế hoạch, các thay đổi sau được tự động detect và ghi vào lịch sử:
- Tiêu đề
- Nội dung
- Loại hoạt động
- Công nghệ
- Giai đoạn
- Kết quả dự án
- Ngày kết thúc

---

## 6. FEATURE SYNC – ĐỒNG BỘ HỆ THỐNG (IMPORT HUB)

**Nguồn tham chiếu code:** [`src/features/systemSync/`](file:///d:/CTIN-SRM/ctin-srm/src/features/systemSync/)

### 6.1. Mô tả chức năng

Module cho phép Admin import dữ liệu hàng loạt từ file Excel (bao gồm Dự án + Worklog) vào hệ thống SharePoint. Đây là tính năng quản trị hệ thống, thực hiện theo quy trình nhiều bước có kiểm soát.

### 6.2. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| SYNC-FR-01 | Upload file Excel chứa dữ liệu Dự án và Worklog | Manager |
| SYNC-FR-02 | Hệ thống đọc và phân tích (parse) file Excel đa sheet | System |
| SYNC-FR-03 | Hệ thống validate dữ liệu cấp độ 1: Kiểm tra định dạng, trường bắt buộc | System |
| SYNC-FR-04 | Hệ thống validate dữ liệu cấp độ 2: Cross-sheet – Kiểm tra mã nhân sự trong worklog có tồn tại trong hệ thống không | System |
| SYNC-FR-05 | Hệ thống validate BU của dự án so với danh mục BU trong hệ thống | System |
| SYNC-FR-06 | Hệ thống validate AM của dự án, phân giải thành email chính thức | System |
| SYNC-FR-07 | Người dùng xem trước (Preview) kết quả phân tích trước khi thực thi | Manager |
| SYNC-FR-08 | Thực thi import theo thứ tự: Dự án → Worklog → Báo cáo tuần | System |
| SYNC-FR-09 | Hiển thị tiến độ import theo từng bước (phần trăm hoàn thành) | System |
| SYNC-FR-10 | Hiển thị kết quả tổng hợp sau khi import (thành công/thất bại) | System |
| SYNC-FR-11 | Cho phép xuất file báo cáo lỗi (chứa các dòng thất bại kèm lý do) | System |
| SYNC-FR-12 | Cho phép sao lưu toàn bộ dữ liệu dự án và worklog từ SharePoint ra file Excel dự phòng khớp mẫu Import Hub | Manager |

### 6.3. Cấu trúc file Excel đầu vào

Hệ thống tự động tìm sheet có tên là số năm 4 chữ số (ví dụ: `2026`, `2025`) trong file Excel tải lên. Trong sheet này, dữ liệu được tổ chức theo khối (block) gồm **3 dòng liên tiếp** cho mỗi nhân sự thuộc một dự án (hoặc hoạt động).

*   **Dòng 1 trong block (Dòng Scope):** Chứa thông tin dự án, vai trò nhân sự và mã phạm vi công việc cho từng tuần.
*   **Dòng 2 trong block (Dòng Effort):** Chứa số ngày công nỗ lực (effort) cho từng tuần.
*   **Dòng 3 trong block (Dòng Description):** Chứa mô tả công việc chi tiết thực hiện cho từng tuần.

#### Chi tiết các cột dữ liệu (Ánh xạ từ Dòng 1 - Dòng Scope):

| Cột | Tên trường trong Code | Mô tả nghiệp vụ |
|---|---|---|
| **Cột 2 (B)** | `projCode` | Mã dự án nội bộ. Nếu là `HOCTAP`, `HOITHAO`, `KHAC` -> xác định là hoạt động phi dự án. |
| **Cột 3 (C)** | `projName` | Tên chính thức của dự án. |
| **Cột 4 (D)** | `description` | Mô tả chung về dự án. |
| **Cột 5 (E)** | `startDate` | Ngày bắt đầu dự án. |
| **Cột 6 (F)** | `empCode` | Mã nhân sự hoặc tiền tố email viết báo cáo (ví dụ: `khoith`). |
| **Cột 7 (G)** | `role` | Vai trò trong dự án (nếu là `PM` hoặc `Leader` -> xác định người phụ trách chính). |
| **Cột 8 (H)** | `customer` | Tên khách hàng của dự án. |
| **Cột 9 (I)** | `bu` | Mã Business Unit quản lý dự án (ví dụ: `GP`). |
| **Cột 10 (J)** | `am` | Email Account Manager phụ trách. |
| **Cột 11 (K)** | `technologies` | Danh sách công nghệ dự án (phân cách bởi dấu phẩy, chấm phẩy, hoặc dấu cộng). |
| **Cột 12 (L)** | `stage` | Tên giai đoạn hiện tại (khớp với danh mục `LST_CategoryProject`). |
| **Cột 13 (M)** | `result` | Tên kết quả dự án (khớp với danh mục `LST_CategoryProject`). |
| **Cột 14 (N)** | `currentProgress` | Mô tả tiến độ hiện tại (text tự do). |
| **Cột 23 (W) -> Cột 74 (BV)** | *Cột tuần động (Tuần 1 - 52)* | Dữ liệu từng tuần tương ứng với 3 dòng trong block:<br>• Dòng 1: Mã phạm vi công việc (`scope`).<br>• Dòng 2: Số ngày công nỗ lực (`effort`).<br>• Dòng 3: Mô tả chi tiết công việc trong tuần (`description`). |
| **Cột 76 (BX)** | `nextPlan` | Kế hoạch dự kiến cho tuần tiếp theo. |
| **Cột 77 (BY)** | `risk` | Khó khăn/Rủi ro gặp phải trong tuần. |
| **Cột 78 (BZ)** | `recommendation` | Kiến nghị/Đề xuất với ban lãnh đạo. |

### 6.4. Quy trình Import theo cấp độ (Cascading Import Stages)

```mermaid
flowchart TD
    A[Upload file Excel] --> B[Parse: Tìm sheet năm & Đọc block 3 dòng thành JSON]
    B --> C[Validation Level 1: Kiểm tra định dạng & trường bắt buộc]
    C --> D[Validation Level 2: Cross-reference - kiểm tra mã nhân sự, BU, AM]
    D --> E{Có lỗi nghiêm trọng?}
    E -->|Có| F[Hiển thị lỗi, yêu cầu sửa file]
    E -->|Không| G[Người dùng xem Preview & xác nhận]
    G --> H{Xác nhận?}
    H -->|Huỷ| I[Kết thúc]
    H -->|Thực thi| J[Bước 1: Phân giải nhân sự - Lấy SharePoint User ID từ email]
    J --> K[Bước 2: Đồng bộ Dự án - Match hoặc Tạo mới]
    K --> L[Bước 3: Xoá Worklog cũ theo cặp Nhân sự + Tuần + Năm]
    L --> M[Bước 4: Insert Worklog mới]
    M --> N[Bước 5: Tổng hợp Báo cáo tuần cho mỗi cặp Nhân sự + Tuần]
    N --> O[Hiển thị kết quả tổng hợp]
    O --> P{Có dòng lỗi?}
    P -->|Có| Q[Xuất file Excel báo cáo lỗi]
    P -->|Không| R[Hoàn thành]
```

### 6.5. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| SYNC-BR-01 | **Phân giải mã nhân sự:** Hệ thống khớp mã nhân sự trong file Excel với email trong `LST_Employees` theo 3 cách: (1) Khớp chính xác tiền tố email; (2) Loại bỏ số cuối rồi khớp lại; (3) Khớp theo tên nhân viên (bỏ dấu) |
| SYNC-BR-02 | **Match dự án:** Ưu tiên khớp theo Tên dự án (`ProjectName`). Nếu tìm thấy → cập nhật thành viên và leader. Nếu không tìm thấy → tạo mới |
| SYNC-BR-03 | **Sinh mã nội bộ khi tạo mới dự án** bằng thuật toán tương tự PRJ-BR-11 |
| SYNC-BR-04 | **Xoá và ghi lại Worklog:** Trước khi insert, hệ thống xoá tất cả worklog cũ của cùng cặp `[Email + Tuần + Năm]` để đảm bảo không trùng lặp |
| SYNC-BR-05 | **Chỉ ghi NextPlan/Risk/Recommendation** vào dòng worklog **mới nhất** của mỗi cặp `[Nhân sự + Dự án]` (tuần có Year*100+Week lớn nhất) |
| SYNC-BR-06 | **Validate BU:** Chuẩn hóa và so khớp với danh sách BU trong `LST_Departments`. Nếu không khớp → ghi cảnh báo nhưng vẫn tiếp tục với giá trị text thô |
| SYNC-BR-07 | **Validate AM:** Nếu AM không phải email và tìm thấy trong `LST_Employees` → tự động chuyển sang email. Nếu không tìm thấy → ghi cảnh báo |
| SYNC-BR-08 | **Kiểm tra AM thuộc BU:** Nếu AM được phân giải thành công và BU hợp lệ → kiểm tra AM có thuộc danh sách nhân viên BU không; nếu không → ghi cảnh báo |
| SYNC-BR-09 | **Throttling Protection:** Các request lên SharePoint được chia thành nhóm nhỏ (5 request/lần) với delay giữa các nhóm; tự động retry 1 lần khi gặp lỗi `429 Too Many Requests` hoặc `503 Service Unavailable` |
| SYNC-BR-10 | **Phân giải Lookup IDs:** Sau khi import Dự án, hệ thống cache lại `ProjectId` trong bộ nhớ để dùng cho import Worklog (đảm bảo thứ tự Level 1 → Level 2) |
| SYNC-BR-11 | **Sao lưu Dự phòng (ExcelExportBackupService):** Cho phép xuất toàn bộ dữ liệu dự án và worklog từ SharePoint, gom nhóm theo năm, gộp ô và định dạng block 3 dòng khớp chính xác mẫu Excel của Import Hub để tải về dự phòng. |
| SYNC-BR-12 | **Lưu trữ Lịch sử Dự án:** Mỗi lần cập nhật thông tin thành viên (Leader & Members) hoặc AM khi match dự án có sẵn, hệ thống tự động ghi nhận sự kiện lịch sử thay đổi dự án. |

---

## 7. TỪ ĐIỂN DỮ LIỆU (DATA DICTIONARY)

### 7.1. LST_CategoryProject – Danh mục

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `Title` | Text | ✓ | Tên danh mục |
| `Description` | Text | | Mô tả |
| `Group` | Text | ✓ | Nhóm: `Giai đoạn`, `Kết quả dự án`, `Công nghệ`, `Phạm vi công việc` |
| `IsStart` | Boolean | | Đánh dấu là điểm bắt đầu |
| `IsFinish` | Boolean | | Đánh dấu là điểm kết thúc |
| `Created` | DateTime | | Ngày tạo |
| `Modified` | DateTime | | Ngày sửa cuối |

### 7.2. LST_Projects – Dự án

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `ProjectName` | Text | ✓ | Tên dự án (UI: Tên dự án) |
| `ProjectInternalCode` | Text | ✓ | Mã nội bộ tự sinh (VD: `GPAM26954`) |
| `ProjectCode` | Text | | Mã dự án chính thức từ APC (sau khi đồng bộ) |
| `Description` | Text | | Mô tả dự án |
| `StartDate` | Date | | Ngày bắt đầu |
| `MilestoneId` | Lookup → LST_CategoryProject | ✓ | Giai đoạn/Cột mốc hiện tại |
| `ProgressId` | Lookup → LST_CategoryProject | | Tiến độ hiện tại (lookup) |
| `CurrentProgress` | Text | | Tiến độ hiện tại (text mô tả tự do) |
| `StatusId` | Lookup → LST_CategoryProject | ✓ | Kết quả dự án |
| `Budget` | Number | | Ngân sách |
| `Customer` | Text | ✓ | Khách hàng |
| `BusinessUnit` | Text | ✓ | Mã Business Unit (VD: `GP`) |
| `AM` | Text | ✓ | Email Account Manager |
| `TechnologiesId` | Multi-Lookup → LST_CategoryProject | ✓ | Danh sách công nghệ |
| `LeaderId` | Person | ✓ | Người phụ trách chính |
| `MembersId` | Multi-Person | | Danh sách thành viên |
| `IsDeleted` | Boolean | | Đánh dấu xoá mềm |
| `Histories` | Text (JSON) | | Lịch sử thay đổi (mảng `IProjectHistoryEvent[]`) |
| `Created` | DateTime | | Ngày tạo |
| `Modified` | DateTime | | Ngày sửa cuối |

### 7.3. LST_Plan – Kế hoạch

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `Title` | Text | ✓ | Tiêu đề kế hoạch |
| `Content` | Text | | Nội dung chi tiết |
| `ActivityType` | Choice | ✓ | `Learning`, `Seminar`, `Other` |
| `CategoryId` | Lookup → LST_CategoryProject | | Công nghệ liên quan |
| `ProgressId` | Lookup → LST_CategoryProject | | Giai đoạn |
| `StatusId` | Lookup → LST_CategoryProject | | Kết quả dự án |
| `EndDate` | Date | | Ngày kết thúc kế hoạch |
| `Author` | Person | ✓ | Người tạo (SharePoint auto) |
| `Histories` | Text (JSON) | | Lịch sử thay đổi (mảng `IPlanHistoryEvent[]`) |
| `Created` | DateTime | | Ngày tạo |
| `Modified` | DateTime | | Ngày sửa cuối |

### 7.4. LST_WorkLog – Nhật ký công việc

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `EmployeeId` | Person | ✓ | Nhân viên (Person or Group) |
| `Week` | Number | ✓ | Số tuần trong năm |
| `Year` | Number | ✓ | Năm |
| `ActivityType` | Choice | ✓ | `Project`, `Learning`, `Seminar`, `Other` |
| `ProjectId` | Lookup → LST_Projects | | Dự án (bắt buộc nếu type=Project) |
| `PlanId` | Lookup → LST_Plan | | Kế hoạch (bắt buộc nếu type≠Project) |
| `CategoryId` | Multi-Lookup → LST_CategoryProject | ✓ | Công nghệ |
| `ProgressId` | Lookup → LST_CategoryProject | ✓ | Giai đoạn |
| `CurrentProgress` | Text | | Tiến độ hiện tại (text) |
| `StatusId` | Lookup → LST_CategoryProject | ✓ | Kết quả dự án |
| `WorklogScopeId` | Multi-Lookup → LST_CategoryProject | | Phạm vi công việc (bắt buộc nếu type=Project) |
| `Effort` | Number | ✓ | Thời lượng (ngày, bội số 0.5, min/max theo config) |
| `Description` | Text | ✓ | Mô tả công việc thực hiện trong tuần |
| `NextPlan` | Text | | Kế hoạch tuần tiếp theo |
| `Risk` | Text | | Rủi ro |
| `Recommendation` | Text | | Đề xuất với lãnh đạo |
| `Created` | DateTime | | Ngày tạo |
| `Modified` | DateTime | | Ngày sửa cuối |

### 7.5. LST_Reports – Báo cáo tuần tổng hợp

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `Title` | Text | | Khóa tổng hợp: `W[Week]-[Year]-[Email]` |
| `EmployeeId` | Person | ✓ | Nhân viên |
| `Week` | Number | ✓ | Số tuần |
| `Year` | Number | ✓ | Năm |
| `Department` | Text | | Mã phòng ban nhân viên |
| `ProjectCount` | Number | | Số lượng worklog loại Dự án |
| `LearnigCount` | Number | | Số lượng worklog loại Học tập *(lưu ý: tên trường có typo trong SP)* |
| `SeminarCount` | Number | | Số lượng worklog loại Hội thảo |
| `OtherCount` | Number | | Số lượng worklog loại Khác |
| `TotalWorklog` | Number | | Tổng số worklog trong tuần |
| `TotalEffort` | Number | | Tổng thời lượng trong tuần (ngày) |
| `Modified` | DateTime | | Ngày cập nhật lần cuối |

### 7.6. LST_Departments – Cơ cấu tổ chức (tham chiếu từ HRM)

| Tên trường | Kiểu dữ liệu | Mô tả |
|---|---|---|
| `Id` | Number | Khóa chính |
| `Title` | Text | Tên phòng ban |
| `Code` | Text | Mã phòng ban (VD: `TVGP`, `GP`, `AM`) |
| `Manager` | Person | Trưởng phòng |
| `DeputyManager` | Person | Phó phòng |
| `Members` | Multi-Person | Danh sách nhân viên |

### 7.7. LST_Employees – Danh sách nhân viên (tham chiếu từ HRM)
 
| Tên trường | Kiểu dữ liệu | Mô tả |
|---|---|---|
| `Id` | Number | Khóa chính |
| `Title` | Text | Họ tên nhân viên |
| `EMail` | Text | Email nhân viên |
| `Department` | Text | Mã phòng ban |

### 7.8. LST_Feedbacks – Ý kiến phản hồi & ghi vết lỗi

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `Title` | Text | ✓ | Tiêu đề phản hồi (UI trích 50 ký tự đầu) |
| `AppName` | Text | ✓ | Tên ứng dụng (Mặc định: `"SRM"`) |
| `Description` | Text | | Nội dung phản hồi chi tiết của người dùng |
| `Star` | Number | | Điểm đánh giá (từ 1 đến 5 sao) |
| `Logs` | Text (JSON) | | Ghi vết hoạt động người dùng trong phiên (activities, userAgent, url...) |

### 7.9. LST_REP_PinnedItems – Ghim công việc yêu thích

| Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả |
|---|---|---|---|
| `Id` | Number | ✓ | Khóa chính SharePoint |
| `Title` | Text | ✓ | Email của nhân sự viết báo cáo (định dạng chữ thường) |
| `PinnedProjectIds` | Text (JSON) | | Chuỗi JSON stringify danh sách ID dự án được ghim (ví dụ: `[26,36]`) |
| `PinnedPlanIds` | Text (JSON) | | Chuỗi JSON stringify danh sách ID kế hoạch được ghim (ví dụ: `[13,14]`) |

---

## 8. FEATURE HOME – TỔNG QUAN & BÁO CÁO DASHBOARD

**Nguồn tham chiếu code:** [`src/features/home/`](file:///d:/CTIN-SRM/ctin-srm/src/features/home/)

### 8.1. Mô tả chức năng

Màn hình Dashboard (Trang chủ) là giao diện đầu tiên người dùng nhìn thấy sau khi truy cập hệ thống. Dashboard được thiết kế theo dạng lưới kéo thả (Grid Layout) và tự động thay đổi cấu trúc hiển thị (Layout Variant) tương ứng với vai trò (Actor) của người dùng hiện tại (Employee, UnitManager, hoặc Manager).

### 8.2. Danh sách các Widget trên Dashboard

| ID Widget | Nhãn hiển thị | Hỗ trợ kích thước | Mô tả tính năng |
|---|---|---|---|
| `week-range-selector` | Khoảng thời gian | 2-cell, 3-cell, 4-cell | Cho phép chọn Năm và số Tuần, hoặc chọn Kỳ báo cáo (Tháng/Quý/Năm) để lọc dữ liệu cho các widget báo cáo. |
| `operational-alerts` | Giám sát vận hành | 1-cell, 2-cell, 3-cell | Cảnh báo dữ liệu bất thường (Nhân viên ghi nhận worklog vượt hạn mức tuần, Dự án chưa được gán leader...). |
| `personal-effort` | Effort tuần này | 2-cell-horizontal | Hiển thị số ngày công Employee đã viết báo cáo trong tuần hiện tại kèm cảnh báo nếu thiếu effort chuẩn. |
| `effort-breakdown` | Phân bổ effort | 2-cell-horizontal | Biểu đồ tròn hiển thị tỉ lệ phần trăm phân bổ thời gian của nhân viên theo 4 loại hoạt động (Dự án, Học tập, Hội thảo, Khác). |
| `project-list` | Danh sách dự án | 2-cell, 4-cell | Danh sách các dự án nhân viên tham gia (PM/Leader/Member) kèm tìm kiếm và lọc. |
| `project-history` | Lịch sử dự án | 2-cell, 4-cell | Dòng thời gian lịch sử thay đổi của các dự án nhân viên tham gia. |
| `manager-summary` | Tổng quan quản lý | 1-cell, 4-cell | KPI tổng hợp: Tổng dự án đang chạy, tổng nhân sự, tỉ lệ hoàn thành báo cáo tuần. |
| `manager-missing-reporters` | Danh sách Chưa báo cáo | 1-cell, 3-cell, 4-cell | Liệt kê các nhân sự thuộc phòng/trung tâm chưa hoàn thành viết nhật ký công việc trong tuần hiện tại. |
| `manager-report` | Báo cáo quản lý | 4-cell | Phân khu báo cáo tổng hợp bao gồm biểu đồ trạng thái dự án, phân bổ theo BU, phân bổ nhân sự (kèm zoom kéo cuộn), và tổng hợp ý kiến tuần (Narrative tabs: Khó khăn, Đề xuất, Kế hoạch tiếp theo). |
| `weekly-worklog-tabs` | Thống kê tuần | 4-cell | Thống kê số lượng bản ghi worklog chi tiết theo từng tuần. |
| `category-breakdown-tabs` | Phân bổ danh mục | 4-cell | Thống kê chi tiết số giờ công và số lượng dự án theo từng danh mục công nghệ. |

### 8.3. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| HOME-FR-01 | Hệ thống tự động kiểm tra vai trò người dùng và hiển thị layout Dashboard tương ứng | System |
| HOME-FR-02 | Xem tổng số ngày công đã báo cáo trong tuần hiện tại và hiển thị thanh đo tiến độ | Employee |
| HOME-FR-03 | Lọc dữ liệu báo cáo Dashboard theo khoảng thời gian (Tuần, Tháng, Quý, Năm) | Manager, UnitManager |
| HOME-FR-04 | Lọc dữ liệu báo cáo Dashboard theo Phòng ban (BU) | Manager |
| HOME-FR-05 | Lọc dữ liệu báo cáo Dashboard theo Phòng ban trực thuộc quản lý (tự động khóa) | UnitManager |
| HOME-FR-06 | Xem danh sách nhân viên chưa báo cáo tuần hiện tại | Manager, UnitManager |
| HOME-FR-07 | Xem biểu đồ phân bổ nhân sự (effort hoặc vai trò), hỗ trợ co giãn kích thước bằng các nút bấm và kéo rê chuột để cuộn | Manager, UnitManager |
| HOME-FR-08 | Hiển thị Modal Phụ lục 02 (Bảng kê chi tiết) để xem chi tiết các gói công việc của nhân sự | Manager, UnitManager |
| HOME-FR-09 | Mở Side Panel để xem chi tiết các worklog của một nhân sự được chọn | Manager, UnitManager |
| HOME-FR-10 | Sao chép nhanh dữ liệu bảng kê phụ lục (TSV format) để dán trực tiếp vào Excel | Manager, UnitManager |
| HOME-FR-11 | Co giãn biểu đồ phân bổ nhân sự (ApexChart) trên Dashboard thông qua các nút zoom (zoomin, zoomout, reset) | Manager, UnitManager |
| HOME-FR-12 | Kéo rê chuột để cuộn ngang (drag-to-scroll) trên biểu đồ phân bổ nhân sự | Manager, UnitManager |
| HOME-FR-13 | Cuộn mượt (scroll to) và highlight các thẻ khó khăn/kiến nghị tuần khi click điều hướng từ các widget khác | Manager, UnitManager |
| HOME-FR-14 | Kích hoạt ô tìm kiếm nhanh (Spotlight Search) bằng phím tắt `Ctrl + K` hoặc `Cmd + K` để tìm kiếm và chuyển hướng trang nhanh | Employee, UnitManager, Manager |

### 8.4. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| HOME-BR-01 | **Phân chia giao diện Dashboard (Layout Variants):** <br>- `Employee`: Chỉ hiển thị `personal-effort`, `effort-breakdown`, `project-list`, `project-history`. <br>- `UnitManager` / `Manager`: Chỉ hiển thị `manager-summary`, `manager-missing-reporters`, `manager-report`. |
| HOME-BR-02 | **Phạm vi hiển thị dữ liệu quản lý (Scope Filtering):** <br>- `UnitManager` chỉ được xem dữ liệu của dự án và nhân sự thuộc phòng ban của mình (Ví dụ: phòng `GP`). <br>- `Manager` được phép xem toàn bộ dữ liệu của Trung tâm và lựa chọn lọc chi tiết theo từng phòng ban. |
| HOME-BR-03 | **Cảnh báo công chuẩn:** <br>- Nếu tổng effort trong tuần của Employee nhỏ hơn 5 ngày công, hệ thống hiển thị cảnh báo màu vàng: *"Effort tuần này chưa đạt mức tiêu chuẩn (5.0 ngày)"*. |
| HOME-BR-04 | **Nguyên tắc tổng hợp dữ liệu Dashboard:** <br>- Dữ liệu trên Dashboard quản lý được hệ thống tổng hợp theo thời gian thực từ bảng `LST_WorkLog` và `LST_Projects` dựa trên khoảng thời gian được chọn ở `WeekRangeSelector`. |
| HOME-BR-05 | **Quy tắc Copy Phụ lục dạng TSV:** Bản sao chép dữ liệu TSV của bảng kê phụ lục 02 tuân thủ cấu trúc cột phân cách bằng tab, đảm bảo khi dán (Ctrl+V) vào Microsoft Excel sẽ tự phân cột chính xác. |
| HOME-BR-06 | **Lọc nhân sự chưa xác định vai trò:** Widget Phụ lục 02 cung cấp checkbox để lọc nhanh các bản ghi nhân sự có vai trò được ghi nhận là "Không xác định", giúp Lãnh đạo phát hiện các worklog bị thiếu thông tin vai trò. |
| HOME-BR-07 | **Spotlight Search (Tìm kiếm nhanh):** Tìm kiếm nhanh hoạt động toàn hệ thống, tự động phân tích từ khóa nhập vào để đề xuất chuyển hướng nhanh đến các trang (Trang chủ, Danh mục, Kế hoạch, Tổng hợp Dự án, Dự án của tôi, Import Hub) hoặc các thao tác hệ thống liên kết khác. |

---
 
## 9. FEATURE FB – PHẢN HỒI HỆ THỐNG & GHI VẾT HOẠT ĐỘNG (SYSTEM FEEDBACK & LOGGING)

**Nguồn tham chiếu code:** [`src/core/services/ActivityLogger.ts`](file:///d:/CTIN-SRM/ctin-srm/src/core/services/ActivityLogger.ts), [`src/core/ui/FeedbackButton/`](file:///d:/CTIN-SRM/ctin-srm/src/core/ui/FeedbackButton/)

### 9.1. Mô tả chức năng

Đây là phân hệ toàn hệ thống (system-wide) hỗ trợ ghi nhận và chẩn đoán lỗi vận hành. Hệ thống tự động thu thập các tương tác và sự kiện lỗi trong phiên duyệt web của người dùng. Khi người dùng gặp lỗi hoặc muốn góp ý, họ có thể gửi ý kiến phản hồi (Feedback) kèm đánh giá sao, tệp đính kèm và logs hoạt động này sẽ tự động được gửi lên để phục vụ công tác xử lý sự cố.

### 9.2. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| FB-FR-01 | Hệ thống tự động ghi vết (log) các hành động nhấp chuột của người dùng trên các thẻ điều hướng, nút bấm | System |
| FB-FR-02 | Hệ thống tự động ghi vết lịch sử chuyển hướng trang (Navigation Logs) | System |
| FB-FR-03 | Hệ thống tự động bắt lỗi Runtime Javascript xảy ra trên trình duyệt và ghi nhận | System |
| FB-FR-04 | Hệ thống tự động chặn bắt các lỗi in ra Console (`console.error`) và lưu giữ | System |
| FB-FR-05 | Hiển thị nút nổi gửi Phản hồi (Floating FAB) ở góc dưới màn hình | Employee, UnitManager, Manager |
| FB-FR-06 | Nhập nội dung phản hồi, đánh giá thang điểm sao (1 - 5) | Employee, UnitManager, Manager |
| FB-FR-07 | Tải lên các tệp tin đính kèm (ảnh chụp màn hình lỗi) | Employee, UnitManager, Manager |
| FB-FR-08 | Hệ thống tự động đóng gói logs hoạt động dạng JSON đính kèm vào dữ liệu gửi đi | System |

### 9.3. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| FB-BR-01 | **Giới hạn bộ nhớ logs:** Bộ nhớ cache logs hoạt động chỉ lưu giữ tối đa **30 sự kiện gần nhất** để tránh quá tải bộ nhớ và đảm bảo hiệu năng trình duyệt. |
| FB-BR-02 | **Lọc sự kiện click rác:** Hệ thống bỏ qua việc ghi vết click đối với các tương tác xảy ra bên trong FAB phản hồi và Panel phản hồi (`#srm-feedback-fab` và `#srm-feedback-portal`). |
| FB-BR-03 | **Tự sinh tiêu đề:** Tiêu đề bản ghi phản hồi (`Title`) tự động cắt lấy tối đa 50 ký tự đầu tiên của nội dung nhập liệu. |
| FB-BR-04 | **Nơi lưu trữ tập trung:** Toàn bộ dữ liệu phản hồi, tệp đính kèm và logs kỹ thuật được lưu trữ tại danh sách `LST_Feedbacks` thuộc SharePoint Site Cổng thông tin (`https://ctinhn.sharepoint.com/sites/cong-thong-tin-doanh-nghiep`). |

---

## 10. TIÊU CHUẨN THIẾT KẾ GIAO DIỆN & TRẢI NGHIỆM NGƯỜI DÙNG (UI/UX STANDARDS)

### 10.1. Các thành phần Dropdown Selection

Để tối ưu hóa trải nghiệm người dùng khi điền biểu mẫu (như biểu mẫu dự án, worklog):
* **Sắp xếp mục đã chọn lên đầu (Gom cụm):** Đối với cả ô chọn nhiều mục (`MultiSelectDropdown` - như chọn Thành viên, Công nghệ) và ô chọn một mục (`SearchableDropdown` - như chọn AM, Người phụ trách chính), các giá trị đã được chọn (selected) sẽ được tự động đưa lên đầu danh sách hiển thị trong menu thả xuống.
* **Giới hạn hiển thị thẻ đã chọn (Tag Collapse):** Trong ô chọn nhiều mục (`MultiSelectDropdown`), giao diện các tag đã chọn bị giới hạn tối đa **3 tag** để hiển thị trực tiếp. Khi người dùng chọn từ tag thứ 4 trở đi, các tag dư ra sẽ được thu gọn lại thành chuỗi `+X mục khác` (ví dụ: `+2 mục khác`) nhằm ngăn ngừa vỡ bố cục dòng và tránh làm lệch nút hành động của form.

### 10.2. Chuẩn hóa dữ liệu HRM (Employee Deduplication)

* **Loại bỏ trùng lặp nhân sự:** Khi tải danh sách nhân viên từ danh bạ HRM gốc thông qua `DepartmentRepository.ts`, hệ thống tự động lọc bỏ các bản ghi nhân viên bị trùng lặp (dựa trên email nhân viên) do dữ liệu đồng bộ thô từ HRM bị trùng, đảm bảo danh sách hiển thị trên các dropdown chọn người luôn duy nhất và chính xác.

---

## PHỤ LỤC: Thuật toán phân tách ngày công (Effort Splitting)

Khi một worklog thuộc về nhiều phạm vi công việc (`scopeTitles`), thời lượng nỗ lực được chia đều cho mỗi phạm vi khi tính toán báo cáo tháng:

$$\text{Effort per Scope} = \frac{\text{Total Effort}}{\text{Số phạm vi được chọn}}$$

**Ứng dụng tại:** [`monthlyReportDashboard.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/home/utils/monthlyReportDashboard.ts)

---

*Tài liệu được tạo tự động từ mã nguồn tại [`src/`](file:///d:/CTIN-SRM/ctin-srm/src). Mọi thay đổi về nghiệp vụ cần được cập nhật đồng thời vào tài liệu này.*
