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
| **UnitManager** | Dự án có leader/member thuộc phòng quản lý (`department`) | Nhân viên trong phòng quản lý (`department`) |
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
> **Quyền quản lý:** Chỉ `Manager` và `UnitManager` mới được CRUD danh mục.

### 2.2. Yêu cầu chức năng (Functional Requirements)

| FR ID | Mô tả | Actor |
|---|---|---|
| CAT-FR-01 | Xem danh sách danh mục, có thể lọc theo nhóm | Manager, UnitManager |
| CAT-FR-02 | Tạo mới một mục danh mục trong một nhóm | Manager, UnitManager |
| CAT-FR-03 | Chỉnh sửa thông tin danh mục | Manager, UnitManager |
| CAT-FR-04 | Xoá danh mục và tự động dọn dẹp liên kết | Manager, UnitManager |
| CAT-FR-05 | Hệ thống hiển thị xác nhận trước khi xoá | System |
| CAT-FR-06 | Hệ thống tự động gỡ liên kết danh mục khỏi Dự án và Worklog khi xoá | System |

### 2.3. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| CAT-BR-01 | Tên danh mục (`Title`) là bắt buộc và không được trùng trong cùng một nhóm |
| CAT-BR-02 | Mỗi nhóm danh mục có thể đánh dấu mục nào là `IsStart` (điểm bắt đầu) và `IsFinish` (điểm kết thúc) |
| CAT-BR-03 | Khi xoá danh mục: Hệ thống tự động cập nhật tất cả Dự án có liên kết đến danh mục đó (gỡ trường `MilestoneId`, `ProgressId`, `StatusId`, `TechnologiesId`), đồng thời ghi nhận sự kiện lịch sử "Cập nhật tự động do thay đổi danh mục" vào lịch sử dự án |
| CAT-BR-04 | Khi xoá danh mục: Hệ thống tự động cập nhật tất cả Worklog có liên kết đến danh mục đó, chuyển các trường tương ứng về `null` |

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
| PRJ-FR-05 | Chỉnh sửa thông tin dự án | Manager, UnitManager |
| PRJ-FR-06 | Xoá dự án (soft delete – đánh dấu `IsDeleted = true`) | Manager, UnitManager |
| PRJ-FR-07 | Quản lý thành viên dự án (Leader & Members) | Manager, UnitManager |
| PRJ-FR-08 | Bật theo dõi đồng bộ với dự án APC | Manager |
| PRJ-FR-09 | Xem timeline trạng thái đồng bộ APC | Manager, UnitManager, Employee |
| PRJ-FR-10 | Hệ thống tự động chuẩn hóa mã dự án khi APC cấp mã chính thức | System |
| PRJ-FR-11 | Hệ thống kiểm tra hợp lệ trước khi lưu | System |
| PRJ-FR-12 | Hệ thống hiển thị lỗi chi tiết khi dữ liệu không hợp lệ | System |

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
| PRJ-BR-09 | **Phân quyền sửa:** `Manager` được sửa mọi dự án; `UnitManager` chỉ sửa dự án có ít nhất 1 thành viên thuộc phòng quản lý |
| PRJ-BR-10 | **Xoá mềm (Soft Delete):** Dự án bị xoá chỉ bị đánh dấu `IsDeleted = true`, dữ liệu worklog liên quan KHÔNG bị xoá |
| PRJ-BR-11 | **Mã nội bộ tự động:** Khi tạo hoặc khi thay đổi BU/AM, hệ thống tự sinh mã mới theo công thức `[BU][AM][YY][NNN]` (VD: `GPAM26954`) |
| PRJ-BR-12 | **Chống trùng mã nội bộ:** Thuật toán thử ngẫu nhiên 30 lần; nếu không tìm được mã mới, quét tuần tự từ 001–999 |
| PRJ-BR-13 | **Mã nội bộ được cập nhật** khi BU hoặc AM của dự án thay đổi |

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
| REP-BR-02 | **Loại hoạt động** (`ActivityType`) là bắt buộc |
| REP-BR-03 | Nếu loại hoạt động là `Project`, trường **Dự án** (`Project`) là bắt buộc |
| REP-BR-04 | **Công nghệ** (`Category`) là bắt buộc với mọi loại worklog |
| REP-BR-05 | **Giai đoạn** (`Progress`) là bắt buộc với mọi loại worklog |
| REP-BR-06 | **Kết quả dự án** (`Status`) là bắt buộc với mọi loại worklog |
| REP-BR-07 | Nếu loại hoạt động là `Project`, **Phạm vi công việc** (`WorklogScope`) là bắt buộc |
| REP-BR-08 | Nếu loại hoạt động **không phải** `Project`, **Kế hoạch** (`Plan`) là bắt buộc |
| REP-BR-09 | Nếu loại hoạt động **không phải** `Project`, **Ngày kết thúc kế hoạch** (`EndDate`) là bắt buộc |
| REP-BR-10 | **Thời lượng** (`Effort`) là bắt buộc, **tối thiểu** và **tối đa** được giới hạn theo cấu hình hệ thống (VD: 0.5 – 7 ngày) |
| REP-BR-11 | **Thời lượng** phải là bội số của **0.5 ngày** (VD: 0.5, 1.0, 1.5, 2.0...) |
| REP-BR-12 | **Mô tả công việc** (`Description`) là bắt buộc |
| REP-BR-13 | Nếu loại hoạt động là `Project`, **Tiến độ hiện tại** (`CurrentProgress`) là bắt buộc |
| REP-BR-14 | **Chỉ Employee** mới được tạo worklog (Manager/UnitManager không tạo worklog) |
| REP-BR-15 | **Chỉ owner** của worklog mới được sửa/xoá worklog của mình |
| REP-BR-16 | **Không thể thay đổi tuần** khi cập nhật worklog |
| REP-BR-17 | **Cơ chế chống trùng lặp (Concurrency Lock):** Mỗi cặp `[Week]-[Year]-[Email]` được khoá trong hàng đợi Promise. Nếu có nhiều tác vụ tổng hợp cùng lúc, chúng được xếp hàng chờ thực hiện tuần tự để tránh race condition trên `LST_Reports` |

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
| PLN-FR-01 | Xem danh sách kế hoạch của bản thân | Employee |
| PLN-FR-02 | Tạo mới kế hoạch | Employee |
| PLN-FR-03 | Chỉnh sửa kế hoạch của bản thân | Employee |
| PLN-FR-04 | Xoá kế hoạch | Employee |
| PLN-FR-05 | Hệ thống ghi lịch sử thay đổi kế hoạch | System |
| PLN-FR-06 | Hệ thống tự động dọn dẹp liên kết kế hoạch khi danh mục bị xoá | System |

### 5.3. Quy tắc nghiệp vụ (Business Rules)

| BR ID | Quy tắc |
|---|---|
| PLN-BR-01 | **Tiêu đề** (`Title`) là bắt buộc |
| PLN-BR-02 | **Loại hoạt động** chỉ bao gồm: `Learning`, `Seminar`, `Other` (không có `Project`) |
| PLN-BR-03 | Chỉ được tạo kế hoạch với các loại hoạt động **không phải** `Project` |
| PLN-BR-04 | Lịch sử thay đổi kế hoạch được lưu dưới dạng JSON trong trường `Histories`, ghi nhận khi tạo mới và khi cập nhật |
| PLN-BR-05 | Mỗi kế hoạch chỉ thuộc về người đã tạo ra nó (`Author`) |
| PLN-BR-06 | Khi danh mục liên kết bị xoá: Hệ thống tự động gỡ trường `CategoryId`, `ProgressId`, `StatusId` khỏi kế hoạch |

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
| SYNC-FR-01 | Upload file Excel chứa dữ liệu Dự án và Worklog | Manager, UnitManager |
| SYNC-FR-02 | Hệ thống đọc và phân tích (parse) file Excel đa sheet | System |
| SYNC-FR-03 | Hệ thống validate dữ liệu cấp độ 1: Kiểm tra định dạng, trường bắt buộc | System |
| SYNC-FR-04 | Hệ thống validate dữ liệu cấp độ 2: Cross-sheet – Kiểm tra mã nhân sự trong worklog có tồn tại trong hệ thống không | System |
| SYNC-FR-05 | Hệ thống validate BU của dự án so với danh mục BU trong hệ thống | System |
| SYNC-FR-06 | Hệ thống validate AM của dự án, phân giải thành email chính thức | System |
| SYNC-FR-07 | Người dùng xem trước (Preview) kết quả phân tích trước khi thực thi | Manager, UnitManager |
| SYNC-FR-08 | Thực thi import theo thứ tự: Dự án → Worklog → Báo cáo tuần | System |
| SYNC-FR-09 | Hiển thị tiến độ import theo từng bước (phần trăm hoàn thành) | System |
| SYNC-FR-10 | Hiển thị kết quả tổng hợp sau khi import (thành công/thất bại) | System |
| SYNC-FR-11 | Cho phép xuất file báo cáo lỗi (chứa các dòng thất bại kèm lý do) | System |

### 6.3. Cấu trúc file Excel đầu vào

File Excel cần có ít nhất **2 sheet**:

**Sheet 1 – Danh sách Dự án:**

| Cột | Mô tả |
|---|---|
| Mã dự án | Mã nội bộ dự án trong file Excel (dùng để khớp với worklog) |
| Tên dự án | Tên chính thức của dự án |
| Mô tả | Mô tả dự án |
| Ngày bắt đầu | Định dạng ngày |
| Khách hàng | Tên khách hàng |
| BU | Mã Business Unit |
| AM | Email hoặc tên AM |
| Công nghệ | Danh sách công nghệ (phân cách bởi dấu phẩy/chấm phẩy/+) |
| Giai đoạn | Tên giai đoạn (khớp với danh mục `LST_CategoryProject`) |
| Kết quả | Tên kết quả (khớp với danh mục `LST_CategoryProject`) |
| Tiến độ hiện tại | Mô tả tiến độ |

**Sheet 2 – Nhật ký công việc:**

| Cột | Mô tả |
|---|---|
| Mã nhân sự | Mã nhân sự hoặc tiền tố email (VD: `khoith`) |
| Vai trò | Vai trò trong dự án (PM/Leader xác định người phụ trách) |
| Mã dự án | Khớp với Mã dự án ở Sheet 1 |
| Tên dự án | Tên dự án |
| Loại hoạt động | `PROJECT`, `LEARNING`, `SEMINAR`, `OTHER` |
| Tuần | Số tuần |
| Năm | Năm |
| Thời lượng | Số ngày nỗ lực |
| Phạm vi | Mã phạm vi công việc |
| Mô tả | Mô tả công việc |
| Giai đoạn | Tên giai đoạn |
| Kết quả | Tên kết quả |
| Kế hoạch tiếp theo | (Tuỳ chọn) |
| Rủi ro | (Tuỳ chọn) |
| Đề xuất | (Tuỳ chọn) |

### 6.4. Quy trình Import theo cấp độ (Cascading Import Stages)

```mermaid
flowchart TD
    A[Upload file Excel] --> B[Parse: Đọc tất cả sheet thành JSON]
    B --> C[Validation Level 1: Kiểm tra định dạng & trường bắt buộc]
    C --> D[Validation Level 2: Cross-Sheet - kiểm tra mã nhân sự, BU, AM]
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

---

## PHỤ LỤC: Thuật toán phân tách ngày công (Effort Splitting)

Khi một worklog thuộc về nhiều phạm vi công việc (`scopeTitles`), thời lượng nỗ lực được chia đều cho mỗi phạm vi khi tính toán báo cáo tháng:

$$\text{Effort per Scope} = \frac{\text{Total Effort}}{\text{Số phạm vi được chọn}}$$

**Ứng dụng tại:** [`monthlyReportDashboard.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/home/utils/monthlyReportDashboard.ts)

---

*Tài liệu được tạo tự động từ mã nguồn tại [`src/`](file:///d:/CTIN-SRM/ctin-srm/src). Mọi thay đổi về nghiệp vụ cần được cập nhật đồng thời vào tài liệu này.*
