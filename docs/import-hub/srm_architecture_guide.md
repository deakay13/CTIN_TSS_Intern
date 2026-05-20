# TÀI LIỆU KIẾN TRÚC KỸ THUẬT & LUỒNG NGHIỆP VỤ HỆ THỐNG CTIN-SRM

Tài liệu này tổng hợp toàn bộ các phân tích chuyên sâu về hệ thống **Status & Report Management (SRM)** thuộc dự án **CTIN HRM**, bao gồm kiến trúc lõi, cơ chế bảo mật phân quyền, đồng bộ hóa mã dự án, và các thuật toán tổng hợp báo cáo phức tạp.

---

## 1. KIẾN TRÚC NỀN TẢNG & TẦNG GIAO TIẾP DỮ LIỆU (DATA LAYER)

Hệ thống SRM được xây dựng dựa trên mô hình **Repository Pattern** kết hợp với **Service Layer** và **ViewModel (MVVM)** theo quy chuẩn [ctin-hrm-conventions](file:///d:/CTIN-SRM/ctin-srm/.agent/skills/ctin-hrm-conventions/SKILL.md).

```mermaid
graph TD
    UI[WebPart UI Component] --> VM[Custom React Hooks / ViewModel]
    VM --> Service[Service Layer]
    Service --> Repo[Repository Layer]
    Repo --> ListRepo[ListRepository]
    ListRepo --> SPRepo[SharePointRepository]
    SPRepo --> SPAPI[SharePoint REST API]
```

### 1.1. Lớp Cơ sở Giao tiếp REST API
*   [SharePointRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/SharePointRepository.ts): Lớp nền tảng quản lý kết nối HTTP, cấu hình timeout, cơ chế tự động thử lại (Retry) và thiết lập header xác thực.
*   [ListRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/ListRepository.ts): Cung cấp các hàm tiện ích chung để tương tác với SharePoint Lists (CRUD, Query OData, Cache).

### 1.2. Cơ chế Ghi Dữ liệu & Phân giải Metadata
Để thực hiện thêm mới/cập nhật, SharePoint REST API yêu cầu cung cấp định danh loại thực thể (`ListItemEntityTypeFullName`). Hệ thống sử dụng một cơ chế Cache tự động tại [ListRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/ListRepository.ts#L383-L428) để tối ưu hiệu năng:
```typescript
private async ensureListItemEntityType(listTitle: string): Promise<string> {
  if (this.listEntityTypeCache && this.listEntityTypeCache.has(listTitle)) {
    return this.listEntityTypeCache.get(listTitle) as string;
  }
  const sanitizedTitle = this.sanitizeListTitle(listTitle);
  const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')?$select=ListItemEntityTypeFullName`;
  const response = await fetchWithRetryAndTimeout(this.context.spHttpClient, endpoint, "GET");
  const json = await response.json();
  const entityTypeName = json?.d?.ListItemEntityTypeFullName || json?.ListItemEntityTypeFullName;
  this.listEntityTypeCache.set(listTitle, entityTypeName);
  return entityTypeName;
}
```

### 1.3. Phân giải Danh tính Người dùng (Ensure User ID)
SharePoint sử dụng ID số nguyên để liên kết các cột thuộc kiểu *Person or Group*. Khi người dùng nhập một email, hệ thống tự động phân giải qua dịch vụ `ensureuser`, hỗ trợ fallback sang định dạng Claims-based của Office 365:
```typescript
public async ensureUser(loginName: string): Promise<number> {
  const endpoint = `${this.webAbsoluteUrl}/_api/web/ensureuser`;
  let response = await fetchWithRetryAndTimeout(this.context.spHttpClient, endpoint, "POST", {
    body: JSON.stringify({ logonName: loginName })
  });
  if (!response.ok && !loginName.includes('|') && loginName.includes('@')) {
    const claimsLoginName = `i:0#.f|membership|${loginName}`;
    response = await fetchWithRetryAndTimeout(this.context.spHttpClient, endpoint, "POST", {
      body: JSON.stringify({ logonName: claimsLoginName })
    });
  }
  const json = await response.json();
  return json?.d?.Id ?? json?.Id;
}
```

---

## 2. PHÂN QUYỀN TRUY CẬP VÀ PHÂN CHIA PHẠM VI DỮ LIỆU (SCOPE & ROLES)

### 2.1. Cấu trúc Vai trò (SRMRole)
Vai trò người dùng được xác định động tại [DepartmentRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/DepartmentRepository.ts) dựa trên vị trí tổ chức của họ trong danh sách phòng ban `LST_Departments`:

| Vai trò (`SRMRole`) | Điều kiện Xác định | Phạm vi Xem Dữ liệu (`Scope`) |
| :--- | :--- | :--- |
| **Manager** | Là Trưởng/Phó của Phòng ban trung tâm (mặc định: `"TVGP"`) | **Center:** Toàn bộ dữ liệu của trung tâm |
| **UnitManager** | Là Trưởng/Phó của các phòng ban con trực thuộc trung tâm | **Department:** Chỉ xem dữ liệu của thành viên thuộc phòng ban quản lý |
| **Employee** | Nhân viên thuộc trung tâm hoặc phòng ban con | **Assigned:** Chỉ xem dữ liệu cá nhân hoặc dự án được chỉ định |

### 2.2. Kỹ thuật Phân mảnh Bộ lọc (OData Filter Chunking)
Khi UnitManager cần lọc dữ liệu cho toàn bộ thành viên trong phòng ban, danh sách email có thể rất lớn, dẫn tới vượt quá giới hạn độ dài URL của truy vấn OData. Để giải quyết, hệ thống áp dụng kỹ thuật chia nhỏ mảng email thành các nhóm (chunk) tối đa 30-50 bản ghi (ví dụ tại [WorklogRepository](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/repositories/WorklogRepository.ts#L178-L205)):
```typescript
const chunkSize = 30;
const allWorklogs: IWorklog[] = [];
for (let i = 0; i < emails.length; i += chunkSize) {
  const chunk = emails.slice(i, i + chunkSize);
  const emailFilter = chunk.map(e => `Employee/EMail eq '${e}'`).join(" or ");
  const filter = `Week eq ${week} and Year eq ${year} and (${emailFilter})`;
  // Gửi request ...
}
```

---

## 3. LUỒNG NGHIỆP VỤ DỰ ÁN & ĐỒNG BỘ MÃ APC (PROJECT SYNC FLOW)

Quy trình quản lý dự án bao gồm việc khởi tạo dự án với mã nội bộ tạm thời, sau đó liên kết đồng bộ với hệ thống quản lý dự án APC tập trung để lấy mã dự án chính thức.

```mermaid
stateDiagram-v2
    [*] --> Draft : Tạo dự án mới (Sinh mã tạm thời)
    Draft --> Submitted : Bật theo dõi & Liên kết mã dự án APC
    Submitted --> PendingBUApproval : Gửi duyệt mã dự án lên cấp BU
    PendingBUApproval --> PendingBODApproval : BU duyệt, chờ Ban Giám Đốc duyệt
    PendingBODApproval --> Approved : Ban Giám Đốc phê duyệt cấp mã chính thức
    Approved --> Normalizing : Hệ thống tự động đồng bộ & Cập nhật mã dự án tại SRM
    Normalizing --> [*]
```

### 3.1. Thuật toán Sinh Mã Dự án Nội bộ Tự động
Để tránh xung đột trùng lặp mã khi nhiều người tạo dự án cùng lúc, [ProjectService](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/services/ProjectService.ts) áp dụng thuật toán sinh mã ngẫu nhiên kết hợp cơ chế kiểm tra và thử lại (Retry Loop):
1.  **Cấu trúc mã:** `[Mã BU] + [Mã AM] + [Năm (YY)] + [3 chữ số ngẫu nhiên từ 001-999]` (Ví dụ: `GPAM26954`).
2.  **Cơ chế kiểm tra:** Hệ thống nạp danh sách mã đang hoạt động thông qua `ProjectRepository.getActiveInternalCodes()`.
3.  **Vòng lặp:** Hệ thống thử sinh ngẫu nhiên tối đa 30 lần. Nếu sau 30 lần đều trùng, hệ thống chuyển sang chế độ quét tuần tự từ `001` đến `999` để tìm mã trống đầu tiên.

### 3.2. Cơ chế Chia tách Danh sách Phía APC (Database Partitioning)
Nhằm tránh lỗi giới hạn hiển thị danh sách của SharePoint (>5000 phần tử), hệ thống APC phân vùng dữ liệu thành các danh sách riêng biệt dựa trên **Năm** và **Mã BU**:
*   **Bảng chi tiết thông tin dự án:** `LST_Projects_[Năm]_[Mã BU]` (Ví dụ: `LST_Projects_2026_GP`).
*   **Bảng quản lý mã dự án:** `LST_ProjectCode_[Năm]` (Ví dụ: `LST_ProjectCode_2026`).

Lớp [SyncRepository](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/repositories/SyncRepository.ts) chịu trách nhiệm tự động xác định tên bảng đích khi thực hiện các tác vụ đồng bộ:
```typescript
function buildDetailListTitle(year: number, bu: string): string {
  return `${DETAIL_LIST_PREFIX}_${year}_${bu}`;
}
function buildCodeListTitle(year: number): string {
  return `${CODE_LIST_PREFIX}_${year}`;
}
```

### 3.3. Tự động Chuẩn hóa Dữ liệu sau Đồng bộ (Background Normalization)
Khi phát hiện một dự án đã được cấp mã chính thức (`Approved`), hàm `enrichProjects` tại [ProjectRepository](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/repositories/ProjectRepository.ts#L656-L715) sẽ tự động chạy một luồng nền để cập nhật mã chính thức vào trường `ProjectCode` tại danh sách dự án SRM:
```typescript
if (nextStoredValue !== project.syncReference) {
  normalizationTasks.push(
    this.persistNormalizedTrackingData({
      id: project.id,
      currentValue: project.syncReference,
      nextValue: nextStoredValue,
      currentProjectName: project.title,
      businessUnitCode: project.businessUnitCode,
      year,
      lookupProjectId: codeStatus?.projectId || project.syncReference,
    })
  );
}
```

---

## 4. CƠ CHẾ KHOÁ CHỐNG TRÙNG LẶP & XUNG ĐỘT GHI (CONCURRENCY LOCK)

> [!WARNING]
> Do SharePoint REST API không hỗ trợ cơ chế khóa dữ liệu (Database Transactions), khi người dùng thực hiện nhiều thao tác lưu Worklog cùng lúc trong cùng một tuần, hệ thống sẽ gặp lỗi mất tính toàn vẹn dữ liệu (Race Condition) trong quá trình tổng hợp báo cáo tuần (`LST_Reports`).

Để khắc phục, [WorklogService](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/services/WorklogService.ts#L200-L238) thiết lập một bộ khóa dạng hàng đợi Promises (`Map<string, Promise<void>>`) theo cặp khóa `[Week]-[Year]-[Email]`:

```typescript
const aggregateLocks: Map<string, Promise<void>> = new Map();

public async aggregateWeeklyReport(
  week: number,
  year: number,
  employeeEmail: string,
): Promise<void> {
  const lockKey = `${week}-${year}-${employeeEmail.toLowerCase()}`;
  
  // Lấy Promise của tác vụ đang chạy trước đó, mặc định là resolved Promise
  const previousTask = aggregateLocks.get(lockKey) || Promise.resolve();

  // Tạo tác vụ hiện tại liên kết tiếp nối sau tác vụ trước đó
  const currentTask = previousTask.then(async () => {
    try {
      const profile = await this.deptRepo.getEmployeeProfile(employeeEmail);
      const mine = await this.worklogRepo.getByWeekForEmployee(week, year, employeeEmail);

      const data: Partial<IWeeklyReport> = {
        department: profile?.deptCode || "",
        projectCount: mine.filter((w) => w.activityType === "Project").length,
        learningCount: mine.filter((w) => w.activityType === "Learning").length,
        seminarCount: mine.filter((w) => w.activityType === "Seminar").length,
        otherCount: mine.filter((w) => w.activityType === "Other").length,
        totalEffort: mine.reduce((sum, w) => sum + w.effort, 0),
      };

      // Thực hiện cập nhật (Upsert) dữ liệu báo cáo tuần
      await this.reportRepo.upsert(week, year, employeeEmail, data);
    } catch (err) {
      logger.error("aggregateWeeklyReport failed:", err);
    }
  }).finally(() => {
    // Giải phóng bộ nhớ sau khi hoàn tất tác vụ
    if (aggregateLocks.get(lockKey) === currentTask) {
      aggregateLocks.delete(lockKey);
    }
  });

  aggregateLocks.set(lockKey, currentTask);
  await currentTask;
}
```

---

## 5. THUẬT TOÁN TỔNG HỢP & PHÂN TÍCH DỮ LIỆU BÁO CÁO THÁNG (BI ENGINE)

Hàm `buildMonthlyReport` tại [monthlyReportDashboard.ts](file:///d:/CTIN-SRM/ctin-srm/src/features/home/utils/monthlyReportDashboard.ts) chịu trách nhiệm biên dịch và tính toán toàn bộ dữ liệu nhật ký thô thành báo cáo kinh doanh tổng hợp định kỳ.

### 5.1. Thuật toán Phân tách Ngày Công Đa Phạm Vi (Effort Splitting)
Đối với các nhật ký công việc được chọn nhiều phạm vi (`scopeTitles`), ngày công nỗ lực (`effort`) sẽ được chia đều để đảm bảo tính chính xác khi phân tích tỷ trọng công việc:
$$\text{Effort Per Scope} = \frac{\text{Total Effort}}{\text{Number of Selected Scopes}}$$

```typescript
const scopeKeys = getWorklogScopeKeys(worklog);
const splitEffort = scopeKeys.length > 0 ? worklog.effort / scopeKeys.length : 0;
scopeKeys.forEach((scopeKey) => {
  row.scopes[scopeKey] = 1;
  row.efforts[scopeKey] += splitEffort;
});
row.totalEffort += worklog.effort;
```

### 5.2. Khớp Mẫu Phạm Vi Công Việc Mờ (Fuzzy Scope Mapping)
Nhằm quy hoạch các mô tả tự do của nhân viên về đúng 8 nhóm công việc cốt lõi của công ty (`KS`, `GP`, `BC`, `HT`, `TS`, `DT`, `HS`, `TK`), hệ thống sử dụng thuật toán chuẩn hóa chuỗi loại bỏ dấu Tiếng Việt:
```typescript
function normalizeForSearch(value?: string | null): string {
  const text = (value || "").trim().toLowerCase();
  const normalized = typeof text.normalize === "function"
    ? text.normalize("NFD").replace(/[\u0300-\u036f]/g, "") // Loại bỏ dấu Tiếng Việt
    : text;
  return normalized.replace(/đ/g, "d").replace(/\s+/g, " ").trim();
}

function resolveWorkPackageKey(title?: string | null): MonthlyWorkPackageKey | null {
  const raw = (title || "").trim();
  const upper = raw.toUpperCase();
  const exact = WORK_PACKAGE_KEYS.find((key) => upper === key || upper.startsWith(`${key} -`));
  if (exact) return exact;

  const text = normalizeForSearch(raw);
  if (!text) return null;
  if (text.includes("khao sat") || text.includes("lam ro")) return "KS";
  if (text.includes("giai phap") || text.includes("sizing") || text.includes("bom")) return "GP";
  if (text.includes("bcnckt") || text.includes("bao cao")) return "BC";
  if (text.includes("poc") || text.includes("hoi thao")) return "HT";
  if (text.includes("spec")) return "TS";
  if (text.includes("hsdt") || text.includes("du thau")) return "DT";
  if (text.includes("sau du an")) return "HS";
  if (text.includes("trien khai")) return "TK";
  return null;
}
```

---

## 6. CƠ CHẾ SINH BIỂU ĐỒ BẰNG HTML5 CANVAS (CHART RENDERER)

Để xuất biểu đồ tĩnh vào file Excel mà không phụ thuộc thư viện đồ họa bên ngoài chạy ở Back-end, hệ thống tự phát triển bộ công cụ vẽ biểu đồ sử dụng Canvas 2D tại [ChartRenderer.ts](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/utils/ChartRenderer.ts).

### 6.1. Thuật toán Nhân đôi Pixel (Retina Anti-Aliasing)
Nhằm đảm bảo biểu đồ không bị mờ nhòe khi đưa vào file Excel, kích thước Canvas thực tế được nhân đôi và sử dụng tỷ lệ vẽ $2\times$ để tối ưu hóa mật độ điểm ảnh:
```typescript
function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  return canvas;
}
```

### 6.2. Thiết lập Biểu đồ Bo góc (Rounded Rectangle)
Hệ thống sử dụng các đường cong góc thông qua `arcTo` để định hình cột biểu đồ mềm mại hơn so với nét vẽ vuông mặc định của Canvas:
```typescript
const r = Math.min(3, barH / 2);
ctx.beginPath();
ctx.moveTo(x + r, y);
ctx.lineTo(x + barW - r, y);
ctx.arcTo(x + barW, y, x + barW, y + r, r);
ctx.lineTo(x + barW, y + barH);
ctx.lineTo(x, y + barH);
ctx.lineTo(x, y + r);
ctx.arcTo(x, y, x + r, y, r);
ctx.closePath();
ctx.fill();
```

---

## 7. CẤU TRÚC XUẤT FILE EXCEL ĐA PHÂN HỆ (EXCEL EXPORTER)

Dịch vụ [ExcelExportService](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/services/ExcelExportService.ts) tổng hợp dữ liệu thành một file Excel cấu trúc 3 Tabs:

### 7.1. Cấu trúc Các Tab Dữ liệu
1.  **Tab "BÁO CÁO":**
    *   Thông tin hành chính tiêu chuẩn của công ty và trung tâm.
    *   Bảng tổng hợp kết quả dự án theo giai đoạn (Tư vấn, Thầu, Triển khai...).
    *   *Ảnh biểu đồ cột đứng:* Biểu diễn trạng thái dự án.
    *   *Ảnh biểu đồ tròn:* Tỷ lệ phân bổ nguồn lực cho các BU.
    *   Báo cáo chi tiết công tác nghiên cứu, kế hoạch tiếp theo và kiến nghị lãnh đạo.
2.  **Tab "Nhân sự T[X]-[Năm]":** Thống kê chi tiết chỉ tiêu công và nỗ lực làm việc thực tế của từng nhân viên trong tháng so sánh 1.
3.  **Tab "Nhân sự T[Y]-[Năm]":** Thống kê chi tiết chỉ tiêu công và nỗ lực làm việc thực tế của từng nhân viên trong tháng so sánh 2.

### 7.2. Thuật toán Tính Ngày Công Tiêu chuẩn Lịch dương
Hệ thống tự động loại bỏ các ngày cuối tuần (Thứ Bảy, Chủ Nhật) trong tháng để làm căn cứ tính chỉ tiêu ngày công của nhân viên:
```typescript
function getWorkingDays(year: number, month: number): number {
  let count = 0;
  const daysInMonth = new Date(year, month, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}
```

---

## 8. CƠ CHẾ XỬ LÝ CASCADING DELETES (CẬP NHẬT LIÊN HOÀN)

Để đảm bảo tính nhất quán của dữ liệu khi một Danh mục phân loại (`Category`) bị người quản lý xóa bỏ khỏi hệ thống, các Repository sẽ tự động rà quét và dọn dẹp các trường liên kết liên quan:

*   **Tại [ProjectRepository](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/repositories/ProjectRepository.ts#L557-L605):** Quét qua toàn bộ dự án, nếu dự án nào có trường `MilestoneId`, `ProgressId`, `StatusId` hoặc mảng `TechnologiesId` chứa ID của danh mục vừa xóa, hệ thống sẽ gỡ bỏ liên kết, đồng thời ghi nhận nhật ký hoạt động thay đổi tự động vào lịch sử dự án (`Histories`).
*   **Tại [WorklogRepository](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/repositories/WorklogRepository.ts#L347-L367):** Tìm tất cả các dòng nhật ký công việc của nhân viên liên kết tới ID danh mục vừa xóa để chuyển giá trị các cột tương ứng về `null`.
