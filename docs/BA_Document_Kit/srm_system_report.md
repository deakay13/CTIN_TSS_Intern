# Báo cáo Tổng quan Hệ thống SRM — CTIN TVGP

> Dữ liệu được xác minh trực tiếp từ toàn bộ codebase (services, viewmodels, repositories).
> Phiên bản cập nhật: 2026-07-10.

---

## 1. Cấu trúc phòng ban (LST_Departments)

```
TVGP  (Trung tâm Tư vấn Giải pháp)  ID: 63   ← center dept
│   Manager:       Nguyen Manh The
│   DeputyManager: Mai Quang Hung, Doan Ngoc Quyet
│   Members (27):  Le Van Triet, Nguyen Ba Duc, Nguyen Minh Tien,
│                  Mai Quang Hung, Doan Ngoc Quyet, Nguyen Van Minh,
│                  Vo Nhat Nam, Trinh Huu Khoi, Vo Minh Phu,
│                  Cao Quoc Tuan, Ngo Kien Cuong, Nguyen Duy Toan,
│                  Nguyen Hoang Long, Vu Truong Giang, Nguyen Ba Quang,
│                  Dinh Van Dung, Nguyen Thi Thanh Huong, Ninh Duy Tuan,
│                  Vu Thi Thanh Tu, Nguyen Xuan Giang, Do Thi Lan Huong,
│                  Nguyen Anh Tuan, Le Thi Hai Yen, Nguyen Van Tre,
│                  Dao Thi Kim Trang, Do Thanh Long, Tran Bao Minh Anh
│
├── TVGP-TD    Phòng Giải pháp Truyền dẫn      ID: 85   SortOrder: 1
│     Manager:  Ngo Kien Cuong
│     Members:  Nguyen Duy Toan, Nguyen Thi Thanh Huong, Vu Thi Thanh Tu,
│               Nguyen Xuan Giang, Dao Thi Kim Trang
│
├── TVGP-BMHT  Phòng Giải pháp Bảo mật, Hệ thống  ID: 94   SortOrder: 2
│     Manager:  Mai Quang Hung
│     Members:  Cao Quoc Tuan, Vu Truong Giang, Do Thanh Long,
│               Do Thi Lan Huong, Tran Bao Minh Anh, Lam Ngoc Linh
│
├── TVGP-CD    Phòng Giải pháp Cơ điện          ID: 95   SortOrder: 3
│     Manager:       Dinh Van Dung
│     DeputyManager: Nguyen Thi Hong Chi
│     Members:  Nguyen Anh Tuan, Le Thi Hai Yen, Nguyen Van Tre,
│               Nguyen Hoang Long, Ninh Duy Tuan, Nguyen Duc Dong, Nguyen Van Khoi
│
└── TVGP-HCM   Phòng Tư vấn giải pháp HCM      ID: 96   SortOrder: 4
      Manager:  Doan Ngoc Quyet
      Members:  Vo Minh Phu, Nguyen Minh Tien, Nguyen Ba Quang,
                Trinh Huu Khoi, Vo Nhat Nam, Le Van Triet,
                Nguyen Van Minh, Nguyen Ba Duc
```

### Các cột nhân sự trong `LST_Departments` và mức độ sử dụng trong SRM

| Cột | Ý nghĩa | Cách SRM sử dụng |
|---|---|---|
| `Manager` | Trưởng phòng / Trưởng trung tâm | Resolve `SRMRole.Manager` (TVGP) hoặc `SRMRole.UnitManager` (phòng con) |
| `DeputyManager` | Phó phòng / Phó trung tâm | Ngang quyền với `Manager` trong mọi nghiệp vụ SRM |
| `Members` | Thành viên chính thức | Tính là thành viên hợp lệ của trung tâm / phòng |
| `Collaborators` | Cộng tác viên | **Được đọc trong code** — tính ngang với `Members`: hợp lệ trong `isMemberOfCenter()`, `getCenterEmails()`, `getEmailsByDeptCode()` và people picker. Hiện tại **dữ liệu trống** trong TVGP |
| `SkipLevelManager` | Quản lý vượt cấp | **Không được sử dụng** — code không đọc cột này ở bất kỳ đâu |

> **Lưu ý:** Lam Ngoc Linh thuộc `Members` của TVGP-BMHT nhưng không xuất hiện trong `TVGP.Members`. Vẫn được nhận diện là thành viên hợp lệ vì `isMemberOfCenter()` quét toàn bộ cây phòng con.

---

## 2. Phân quyền hệ thống (SRMRole)

### Logic resolve role — `DepartmentRepository.getUserSRMRole()`

```
1. Kiểm tra Manager của TVGP          → SRMRole.Manager
2. Kiểm tra DeputyManager của TVGP    → SRMRole.Manager
3. Kiểm tra Manager/DeputyManager
   của bất kỳ phòng con nào của TVGP  → SRMRole.UnitManager
4. Còn lại                            → SRMRole.Employee
```

> Ai match bước nào thì dừng tại đó. `Collaborators` và `Members` **không** được dùng để xác định role.

### Manager (3 người) — xem toàn bộ trung tâm

| Tên | Vị trí | Ghi chú |
|---|---|---|
| Nguyen Manh The | Manager TVGP | Bước 1 |
| Mai Quang Hung | DeputyManager TVGP | Bước 2 (dù cũng là Manager TVGP-BMHT) |
| Doan Ngoc Quyet | DeputyManager TVGP | Bước 2 (dù cũng là Manager TVGP-HCM) |

### UnitManager (3 người) — xem dữ liệu phòng mình

| Tên | Vị trí | Phòng |
|---|---|---|
| Ngo Kien Cuong | Manager | TVGP-TD |
| Dinh Van Dung | Manager | TVGP-CD |
| Nguyen Thi Hong Chi | DeputyManager | TVGP-CD |

> Nguyen Thi Hong Chi không có trong `TVGP.Members` nhưng vẫn là `UnitManager` vì bước 3 kiểm tra `DeputyManager` của phòng con TVGP-CD.

### Employee (23 người) — chỉ xem dữ liệu bản thân / được giao

| STT | Tên | Phòng |
|---|---|---|
| 1 | Le Van Triet | TVGP-HCM |
| 2 | Nguyen Ba Duc | TVGP-HCM |
| 3 | Nguyen Minh Tien | TVGP-HCM |
| 4 | Nguyen Van Minh | TVGP-HCM |
| 5 | Vo Nhat Nam | TVGP-HCM |
| 6 | Trinh Huu Khoi | TVGP-HCM |
| 7 | Vo Minh Phu | TVGP-HCM |
| 8 | Nguyen Ba Quang | TVGP-HCM |
| 9 | Cao Quoc Tuan | TVGP-BMHT |
| 10 | Vu Truong Giang | TVGP-BMHT |
| 11 | Do Thanh Long | TVGP-BMHT |
| 12 | Do Thi Lan Huong | TVGP-BMHT |
| 13 | Tran Bao Minh Anh | TVGP-BMHT |
| 14 | Nguyen Duy Toan | TVGP-TD |
| 15 | Nguyen Thi Thanh Huong | TVGP-TD |
| 16 | Vu Thi Thanh Tu | TVGP-TD |
| 17 | Nguyen Xuan Giang | TVGP-TD |
| 18 | Dao Thi Kim Trang | TVGP-TD |
| 19 | Ninh Duy Tuan | TVGP-CD |
| 20 | Nguyen Anh Tuan | TVGP-CD |
| 21 | Le Thi Hai Yen | TVGP-CD |
| 22 | Nguyen Van Tre | TVGP-CD |
| 23 | Nguyen Hoang Long | TVGP-CD |

> `Lam Ngoc Linh` (TVGP-BMHT), `Nguyen Duc Dong`, `Nguyen Van Khoi` (TVGP-CD) không xuất hiện trong `TVGP.Members` nhưng hợp lệ trong hệ thống qua phòng con.

---

## 3. Menu & Quyền truy cập theo Role

### Sidebar (`Srm.tsx`)

| Menu | Manager | UnitManager | Employee |
|---|---|---|---|
| Trang chủ | ✅ | ✅ | ✅ |
| Dự án | ✅ | ✅ | ✅ |
| Báo cáo | ✅ | ✅ | ✅ |
| Kế hoạch | ✅ | ✅ | ✅ |
| Danh mục | ✅ | ✅ | ❌ ẩn |
| Import Hub | ✅ | ❌ ẩn | ❌ ẩn |

> **Cơ chế:** `Srm.tsx` gọi `getUserSRMRole()` sau khi render rồi gọi `setHiddenSidebarItems(["categories", "systemSync"])` cho Employee và `setHiddenSidebarItems(["systemSync"])` cho UnitManager. Đây là ẩn UI — các route vẫn tồn tại nhưng logic trong từng page/service bảo vệ thêm.

---

## 4. Module Dự án (PRJ)

### 4.1 Phạm vi dữ liệu — `ProjectService.getScopeInfo()` + `ProjectRepository.getProjectsByScope()`

| Role | Scope | Dữ liệu thấy |
|---|---|---|
| Manager | `center` | Tất cả dự án (`IsDeleted ≠ 1`) |
| UnitManager | `department` | Dự án có `leaderEmail` **hoặc** bất kỳ `memberEmails` nào thuộc `deptEmails` phòng mình, **cộng** với dự án mà chính UnitManager là leader/member |
| Employee | `assigned` | Chỉ dự án mà mình là `leaderEmail` hoặc trong `memberEmails` |

> `deptEmails` của phòng = tập hợp tất cả email trong `Manager + DeputyManager + Members + Collaborators` của phòng đó.

### 4.2 Tạo dự án — `ProjectService.create()`

| Role | Quyền |
|---|---|
| Manager | ✅ |
| UnitManager | ✅ |
| Employee | ❌ — `assertCanCreate()` throw error |

**Validate bắt buộc** (`ProjectService.validate()`): `title`, `leaderEmail`, `technologyIds` (≥ 1), `milestoneId`, `statusId`, `customer`, `businessUnitCode`, `am`.

### 4.3 Sửa dự án — `ProjectService.update()` + `canEdit()`

| Role | Điều kiện được sửa |
|---|---|
| Manager | Luôn ✅ |
| UnitManager | `leaderEmail` của dự án thuộc `deptEmails` phòng mình. Nếu dự án chưa có leader → ✅ nếu mình là `authorEmail` |
| Employee | ✅ chỉ nếu mình chính là `leaderEmail` |
| Mọi role (trừ Manager) | ❌ nếu `milestone.isFinish = true` **hoặc** `status.isFinish = true` |

**Giới hạn bổ sung:**
- `Employee` không thể thay đổi `memberEmails` — service phát hiện và throw error.
- Khi `BusinessUnit` hoặc `AM` thay đổi → mã nội bộ **được sinh lại tự động**.
- Kiểm tra concurrency: so sánh `modifiedAt` lúc load vs lúc submit — nếu khác → báo xung đột.

### 4.4 Xóa dự án (soft delete) — `ProjectService.delete()`

| Role | Điều kiện |
|---|---|
| Manager | ✅ |
| UnitManager | ✅ nếu thỏa `canEdit()` **và** tất cả `memberEmails` đều thuộc `deptEmails` phòng mình (không chéo phòng) |
| Employee | ❌ — bị chặn tường minh |

### 4.5 Xem chi tiết dự án — `ProjectService.getById()` + `canView()`

| Role | Điều kiện |
|---|---|
| Manager | Luôn ✅ |
| UnitManager | ✅ nếu bản thân là leader/member, **hoặc** `leaderEmail` của dự án thuộc `deptEmails` phòng mình |
| Employee | ✅ nếu bản thân là `leaderEmail` hoặc trong `memberEmails` |

### 4.6 Danh sách Leader/Member trong form — `useProjectFormVM`

| Role | Danh sách người chọn |
|---|---|
| Manager | Toàn bộ `getCenterEmails()` (Manager + DeputyManager + Members + Collaborators của TVGP và phòng con); Manager **bị loại khỏi `memberOptions`** nhưng vẫn có thể là leader |
| UnitManager | Như Manager — toàn bộ `getCenterEmails()` |
| Employee | Không vào form tạo; form sửa chỉ được thay đổi các trường không bị khóa |

> ⚠️ Nếu UnitManager đổi `leaderEmail` sang người thuộc phòng khác → sau khi lưu, UnitManager **mất quyền sửa/xóa** dự án đó.

### 4.7 Cảnh báo gỡ quản lý khỏi Members

Khi form sửa phát hiện gỡ người có `SRMRole.Manager` hoặc `SRMRole.UnitManager` khỏi `memberEmails`:
1. Popup confirm xuất hiện trước khi lưu.
2. Nếu xác nhận → ghi thêm cảnh báo vào audit log.

### 4.8 Bộ lọc thời gian theo Worklog

- `Tuần / Tháng / Quý`: chỉ hiển thị dự án có worklog trong kỳ đó (dùng `worklogProjectIds`).
- `Năm`: hiển thị toàn bộ dự án thuộc phạm vi (không lọc theo worklog).
- Worklog cache client-side: TTL = 60 giây, tối đa 20 entries.

---

## 5. Module Kế hoạch (PLN)

`PlanService` không inject `DepartmentRepository` — hoàn toàn không dùng `SRMRole`.

| Thao tác | Điều kiện |
|---|---|
| Tạo kế hoạch | Mọi role (không kiểm tra) |
| Xem kế hoạch | Chỉ kế hoạch do **chính mình tạo** (`createdByEmail`) |
| Sửa kế hoạch | Chỉ **người tạo** |
| Xóa kế hoạch | Chỉ **người tạo** |

**Validate bắt buộc** (`PlanService.validate()`): `title`, `content`, `categoryId`, `phaseId`, `statusId`, `endDate`, `activityType` ≠ `"Project"`.

> Kế hoạch bị gỡ tham chiếu `categoryId` nếu danh mục bị xóa (bởi `CategoryService.delete()`).

---

## 6. Module Worklog / Báo cáo (REP)

### 6.1 Phạm vi dữ liệu — `WorklogService.getScopeInfo()`

| Role | Scope | Dữ liệu thấy |
|---|---|---|
| Manager | `center` | Toàn bộ worklog (không filter email) |
| UnitManager | `department` | Worklog của `deptEmails` phòng mình (server-side filter) |
| Employee | `own` | Chỉ worklog của bản thân (server-side filter) |

### 6.2 Tạo worklog — `WorklogService.create()`

**Điều kiện tạo:**
1. `isMemberOfCenter(email)` = `true` — kiểm tra trong cả `Manager + DeputyManager + Members + Collaborators` của TVGP và phòng con. Không kiểm tra `SRMRole`.
2. **Dự án chọn trong form**: chỉ dự án mà bản thân là `leaderEmail` hoặc trong `memberEmails` (filter client-side, không theo role).
3. **Kế hoạch chọn trong form**: chỉ kế hoạch do `createdByEmail === currentUserEmail`.

**Validate bắt buộc** (`WorklogService.validate()`):
- `week`, `year`, `activityType`
- Nếu `activityType === "Project"`: cần `projectId`, `currentProgress`, `scopeIds` (≥ 1)
- Nếu `activityType !== "Project"`: cần `planId`, `endDate`
- Luôn cần: `categoryIds` (≥ 1), `phaseId`, `statusId`, `description`
- `effort` từ 0.5 đến 7 ngày, bội số của 0.5

### 6.3 Sửa / Xóa worklog — `WorklogService.canEdit()`

```ts
worklog.employeeEmail.toLowerCase() === actorEmail.toLowerCase()
```

- Không thể thay đổi `week`/`year` khi sửa — throw error.
- Mọi role khác kể cả Manager, UnitManager đều **không thể** sửa/xóa worklog của người khác.
- Sau mỗi create/update/delete → trigger `aggregateWeeklyReport()` trong background.

### 6.4 WeeklyReport aggregation — `WorklogService.aggregateWeeklyReport()`

Dùng queue lock (`aggregateLocks: Map<string, Promise<void>>`), key = `"week-year-email"`.
Tổng hợp: `projectCount`, `learningCount`, `seminarCount`, `otherCount`, `totalWorklog`, `totalEffort` → upsert vào `LST_Reports`.

### 6.5 Tab Báo cáo worklog trong chi tiết Dự án (UI layer)

| Role | Dữ liệu thấy |
|---|---|
| Manager | Toàn bộ worklog của dự án |
| UnitManager là leader **hoặc** author của dự án | Toàn bộ worklog của dự án |
| UnitManager không phải leader/author | Chỉ worklog của `deptEmails` phòng mình |
| Employee | Không có tab này |

---

## 7. Module Danh mục (CAT)

`CategoryService.canView()` = role là `Manager` **hoặc** `UnitManager`.

| Thao tác | Manager | UnitManager | Employee |
|---|---|---|---|
| Xem danh mục | ✅ | ✅ | ❌ |
| Tạo danh mục | ✅ | ❌ | ❌ |
| Sửa danh mục | ✅ | ❌ | ❌ |
| Xóa danh mục | ✅ | ❌ | ❌ |

**Quy tắc nghiệp vụ:**
- `title` và `description` bắt buộc.
- `group` bất biến sau khi tạo — service giữ lại `group` cũ dù payload có gửi lên.
- Unique per group: không tạo 2 danh mục cùng `title` trong cùng `group`.
- Khi xóa → tự động `removeCategoryReference(id)` ở cả `ProjectRepository`, `WorklogRepository`, `PlanRepository`.

---

## 8. Module Import Hub (SYNC)

| Thao tác | Manager | UnitManager | Employee |
|---|---|---|---|
| Truy cập menu | ✅ | ❌ ẩn | ❌ ẩn |
| Upload Excel & sync | ✅ | ❌ | ❌ |
| Export backup | ✅ | ❌ | ❌ |

**Luồng Import Hub (`SyncExecutionService.executeSync()`):**
1. Map mã nhân viên → email qua `LST_Employees`.
2. Match/tạo dự án theo `ProjectCode` + `ProjectInternalCode`.
3. Xóa worklog cũ của kỳ đó, insert lại worklog mới.
4. Aggregate `LST_Reports` cho từng user.

`ExcelExportBackupService` — export backup toàn bộ dữ liệu hiện tại ra Excel.

---

## 9. Module Trang chủ (HOME)

`useHomePageVM` điều phối 3 sub-VM:

### 9.1 `usePersonalDashboardVM` — Mọi role
Worklog cá nhân theo `selectedPeriod` → `personalEffort`, `effortBreakdown`.

### 9.2 `useTeamDashboardVM` — Manager + UnitManager
- Dự án theo scope, worklog team, `managerSummary` (headcount, totalEffort, totalHeadcount).
- `monthlyReport` (báo cáo tháng theo milestone/status/scope), so sánh kỳ trước.
- `departments`: phòng con với `memberEmails` (bao gồm Collaborators nếu có).
- Employee: không load, return rỗng ngay.

### 9.3 `useOperationalAlertsVM` — Manager + UnitManager
- `missingReporters`: nhân viên chưa nộp worklog tuần hiện tại, nhóm theo phòng (loại trừ Manager/UnitManager).
- `operationalNarratives`: tổng hợp `risk`, `nextPlan`, `recommendation` từ worklog tuần.
- Employee: không load, return rỗng ngay.

---

## 10. Mã nội bộ dự án (`internalCode`)

```
{BU_CODE}{AM_CODE}{YY}{NNN}
```

| Phần | Nguồn | Cách sinh |
|---|---|---|
| `BU_CODE` | `businessUnitCode` | Bỏ dấu → trim → xóa khoảng trắng → UPPERCASE. `"Vietlot"` → `"BU"` |
| `AM_CODE` | `am` | Lấy phần trước `@` → bỏ dấu → xóa khoảng trắng → UPPERCASE |
| `YY` | Năm tạo | 2 chữ số cuối |
| `NNN` | Số thứ tự | 3 chữ số (001–999), không trùng prefix |

**Thuật toán sinh NNN:** thử 30 lần random → nếu hết thì lặp tuần tự 001–999.
**Retry khi tạo:** tối đa 3 lần với jitter 500–1500ms nếu có race condition.

---

## 11. Đồng bộ mã APC

```
SRM Project ──[syncReference]──► APC Project Code (LST_ProjectCodeSync)
```

`syncCodeStatus`: `active` / `pending` / `expired`.

---

## 12. Audit Log (Lịch sử thay đổi)

Ghi vào `Histories` (JSON array trong trường văn bản của dự án/kế hoạch):

```json
{
  "action": "Tạo dự án",
  "timestamp": "2026-07-10T08:00:00.000Z",
  "actorName": "Nguyen Manh The",
  "actorEmail": "nguyen.manh.the@ctin.vn",
  "details": "Chi tiết cập nhật:\n• Tên dự án: ... ➔ ..."
}
```

**Các hành động được ghi tự động:**
- Tạo / Sửa / Xóa dự án (diff từng trường: title, mô tả, ngày, giai đoạn, tiến độ, kết quả, ngân sách, khách hàng, BU, AM, công nghệ, leader, members)
- Sinh lại mã nội bộ khi BU/AM thay đổi
- Gỡ Manager/UnitManager khỏi members (kèm cảnh báo)
- Bật / đổi theo dõi APC
- Xóa worklog (ghi vào history của dự án **và** kế hoạch liên quan)
- Gỡ danh mục khi danh mục bị xóa

---

## 13. Pinned Items (Ghim)

`LST_REP_PinnedItems` — mỗi user lưu `projectIds` và `planIds` đã ghim.
- Optimistic update + serial upsert queue tránh race condition.
- Rollback khi upsert thất bại.

---

## 14. Concurrency & Data Integrity

| Cơ chế | Nơi áp dụng | Mô tả |
|---|---|---|
| `modifiedAt` check | Sửa dự án | So sánh lúc load vs lúc submit |
| Retry + jitter (500–1500ms) | Tạo dự án | Tối đa 3 lần |
| `aggregateLocks` queue | WeeklyReport | Map lock per `week-year-email` |
| AbortController | Load dự án, worklog | Hủy request khi component unmount |
| Global cache + inflight dedup | `DepartmentRepository` | Chỉ 1 request `getAllDepartments()` dù nhiều instance |
| Optimistic update + serial queue | Pinned Items | Rollback khi upsert thất bại |

---

## 15. Kiến trúc kỹ thuật

```
SharePoint Lists — HRM site
├── LST_Departments    → phân quyền role & scope
└── LST_Employees      → thông tin nhân viên

SharePoint Lists — SRM site
├── LST_Projects           → dữ liệu dự án
├── LST_WorkLog            → nhật ký công việc
├── LST_Plans              → kế hoạch (phi dự án)
├── LST_Reports            → báo cáo tuần (auto-aggregated)
├── LST_Categories         → danh mục master
├── LST_ProjectCodeSync    → đồng bộ mã APC
├── LST_REP_PinnedItems    → danh sách ghim của mỗi user
└── LST_Feedbacks          → phản hồi người dùng

Code Layer
├── repositories/    → SP REST API + item mapping + global cache
├── services/        → business logic & phân quyền nghiệp vụ
├── viewmodels/      → state management & computed permissions
└── components/      → React UI (SPFx WebPart)
```
