# HƯỚNG DẪN PHÁT TRIỂN TSS CỐT LÕI (TSS CORE DEVELOPMENT PATTERNS)

Tài liệu này tổng hợp 6 nhóm kỹ năng lập trình cốt lõi và các pattern code chuẩn của dự án TSS. Đây là cẩm nang kỹ thuật giúp tăng tốc độ phát triển cho các Phase tiếp theo (Phase 2 & Phase 3) và làm cơ sở cho AI Agent nắm bắt nhanh codebase.

---

## 1. GIAO TIẾP SHAREPOINT REST API (ODATA BATCH & LIMITS)

Dự án sử dụng cơ chế kết nối qua lớp cơ sở [ListRepository](file:///d:/CTIN-TSS/ctin-tss/src/core/repositories/ListRepository.ts) kế thừa `spHttpClient` của SPFx (Không sử dụng thư viện PnP JS).

### 1.1. Phân giải User ID từ Email (Ensure User ID)
Kiểu dữ liệu cột Người dùng (*Person or Group*) trong SharePoint lưu trữ bằng ID số nguyên. Trước khi lưu, phải gọi `ensureUser` để phân giải email thành ID tương ứng:
```typescript
const empId = await this.ensureUser("employee.email@ctin.vn");
const body = {
  EmployeeId: empId, // Tên cột thực tế kết hợp hậu tố Id
};
```

### 1.2. Kỹ thuật OData Filter Chunking (Lách giới hạn độ dài URL)
Khi UnitManager cần truy vấn dữ liệu cho toàn bộ thành viên trong phòng ban, danh sách lọc `Employee/EMail eq 'email'` có thể vượt quá giới hạn ký tự URL của SharePoint. Giải pháp là chia nhỏ mảng email thành các nhóm (chunk) tối đa 30 phần tử:
```typescript
const EMAIL_CHUNK_SIZE = 30;
const results: IWorklog[] = [];
for (let i = 0; i < emails.length; i += EMAIL_CHUNK_SIZE) {
  const chunk = emails.slice(i, i + EMAIL_CHUNK_SIZE);
  const emailFilter = chunk.map(e => `Employee/EMail eq '${e}'`).join(" or ");
  const filter = `Week eq ${week} and Year eq ${year} and (${emailFilter})`;
  const items = await this.getAllItems(LIST_TITLE, { filter });
  results.push(...items);
}
```

### 1.3. Ghi dữ liệu hàng loạt (OData $batch)
Khi import dữ liệu lớn (Import Hub), hệ thống sử dụng `SPHttpClientBatch` (OData batch) thông qua phương thức `addItemsInBatch` tại [ListRepository](file:///d:/CTIN-TSS/ctin-tss/src/core/repositories/ListRepository.ts) để gom tối đa 100 requests thành một cuộc gọi API duy nhất, tránh lỗi `429 Too Many Requests`.

---

## 2. KIẾN TRÚC THƯ MỤC & MẪU THIẾT KẾ MVVM

Dự án áp dụng mô hình MVVM (Model-View-ViewModel) chia tách rõ ràng vai trò xử lý:

```
src/features/{feature-name}/
├── models/           # Interfaces (I{Name}.ts)
├── repositories/     # Tầng giao tiếp dữ liệu thô (SharePoint Lists)
├── services/         # Tầng nghiệp vụ xử lý logic chính (Business logic)
├── viewmodels/       # ViewModel quản lý state & handlers (React Hook useXxxVM)
├── pages/            # View hiển thị giao diện chính (React Pages)
└── components/       # UI Components tái sử dụng
```

### 2.1. Phân chia nhiệm vụ trong Code
*   **View (UI):** Chỉ hiển thị JSX và lấy dữ liệu, handlers từ ViewModel. Không gọi API trực tiếp.
*   **ViewModel (React Hook):** Quản lý state, thực hiện xử lý bất đồng bộ bằng cách gọi Service, xử lý hiệu ứng `useEffect`.
*   **Service Layer:** Chứa luật nghiệp vụ (Business Rules), validate dữ liệu đầu vào.
*   **Repository Layer:** Chỉ làm nhiệm vụ gọi API SharePoint để lấy dữ liệu thô và map thành Model định kiểu chuẩn.

### 2.2. Khai báo Path Aliases bắt buộc
Luôn sử dụng bí danh đường dẫn đã cấu hình tại [tsconfig.json](file:///d:/CTIN-TSS/ctin-tss/tsconfig.json):
*   `@core/*` -> Hướng đến `src/core/*` (Base Repositories, Helpers, UI chung).
*   `@features/*` -> Hướng đến `src/features/*` (Các phân hệ chức năng).
*   `@config/*` -> Hướng đến `src/config/*` (File cấu hình môi trường).

---

## 3. CƠ CHẾ KHÓA TRANH CHẤP GHI (CONCURRENCY LOCKING)

SharePoint REST API không hỗ trợ cơ chế giao dịch (Database Transactions), do đó khi người dùng thực hiện lưu liên tiếp các Worklog trong một tuần, hệ thống sẽ tính toán trùng lặp trên dòng tuần `LST_Reports` (Race Condition).

### Pattern xử lý tuần tự (Promise Queue):
Sử dụng một hàng đợi bằng Promise Map dạng `aggregateLocks` định danh duy nhất theo `[Week]-[Year]-[Email]` tại [WorklogService](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/WorklogService.ts) để tuần tự hóa các yêu cầu cập nhật:
```typescript
const aggregateLocks: Map<string, Promise<void>> = new Map();

public async aggregateWeeklyReport(week: number, year: number, email: string): Promise<void> {
  const lockKey = `${week}-${year}-${email.toLowerCase()}`;
  
  // Lấy promise của tác vụ đang chạy trước đó, mặc định resolved
  const previousTask = aggregateLocks.get(lockKey) || Promise.resolve();

  // Tạo tác vụ mới nối tiếp sau tác vụ trước đó
  const currentTask = previousTask.then(async () => {
    // Thực thi nghiệp vụ tính toán đếm và tổng hợp dữ liệu
    await this.reportRepo.upsert(week, year, email, data);
  }).finally(() => {
    // Giải phóng bộ nhớ khi hoàn thành
    if (aggregateLocks.get(lockKey) === currentTask) {
      aggregateLocks.delete(lockKey);
    }
  });

  aggregateLocks.set(lockKey, currentTask);
  await currentTask;
}
```

---

## 4. XỬ LÝ EXCEL CLIENT-SIDE & VẼ BIỂU ĐỒ CANVAS TĨNH

### 4.1. Phân tích Excel đa sheet bằng `exceljs`
Sử dụng thư viện `exceljs` để xử lý file tải lên ở máy khách (client), bóc tách dữ liệu theo định dạng dòng để đọc nhanh:
```typescript
import * as ExcelJS from "exceljs";

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.load(fileBuffer);
const worksheet = workbook.getWorksheet(sheetName);
worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
  // Đọc dữ liệu từ row.getCell(colIndex).value
});
```

### 4.2. Vẽ biểu đồ bằng Canvas và Nhúng Base64 vào Excel
Để nhúng biểu đồ động vào file Excel xuất ra mà không phụ thuộc thư viện đồ họa ở back-end:
1.  **Vẽ biểu đồ bằng Canvas 2D:** Sử dụng tỷ lệ scale x2 để hình ảnh sắc nét không bị nhòe:
    ```typescript
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    // Thực hiện vẽ ctx.fillRect, ctx.arcTo...
    ```
2.  **Chuyển đổi Base64 và Chèn Excel:** Chuyển canvas thành URL Base64 và nhúng trực tiếp bằng thư viện `xlsx-populate` hoặc `exceljs`:
    ```typescript
    const base64Image = canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
    const imageId = workbook.addImage({
      base64: base64Image,
      extension: 'png',
    });
    worksheet.addImage(imageId, 'B5:K20'); // Chèn vào vùng ô mong muốn
    ```

---

## 5. CƠ CHẾ ĐIỀU HƯỚNG DEEP LINKING TRONG MICROSOFT TEAMS

Để hỗ trợ người dùng chuyển trang tự động trực tiếp từ bên ngoài vào sâu các trang con trong tab Teams, hệ thống sử dụng định dạng deep link đóng gói context:

### 5.1. Cấu trúc đóng gói Deep Link
```typescript
const context = {
  subEntityId: "routeKey:itemId:year", // Gồm khóa route và các param động phân tách bởi dấu ":"
};
const contextEncoded = encodeURIComponent(JSON.stringify(context));
const teamsDeepLink = `https://teams.microsoft.com/l/entity/${appId}/${entityId}?context=${contextEncoded}`;
```

### 5.2. Giải mã Context từ URL Query
Trong trường hợp ứng dụng chạy trên web hoặc Teams chưa tải kịp SDK, hệ thống tự giải mã base64 context từ URL:
```typescript
const urlObj = new URL(window.location.href);
const contextParam = urlObj.searchParams.get('context');
if (contextParam) {
  const decoded = atob(contextParam); // Decode Base64
  const parsedContext = JSON.parse(decoded);
  const subEntityId = parsedContext.page?.subPageId || parsedContext.subEntityId;
  // Phân tích subEntityId theo dấu ":" để lấy routeKey, itemId...
}
```

---

## 6. PHÂN QUYỀN ĐỘNG DỰA TRÊN CƠ CẤU TỔ CHỨC (RBAC)

Hệ thống phân quyền TSS được xác định động dựa trên dữ liệu phòng ban từ danh sách `LST_Departments` của SharePoint thông qua [DepartmentRepository](file:///d:/CTIN-TSS/ctin-tss/src/core/repositories/DepartmentRepository.ts).

### 6.1. Quy tắc Ánh xạ Vai trò (`TSSRole`)
*   **Manager:** Email người dùng trùng khớp với trường `Manager` hoặc `DeputyManager` của phòng ban cấp Trung tâm (mặc định: `TVGP`). Có quyền xem toàn bộ dữ liệu (Phạm vi `center`).
*   **UnitManager:** Email người dùng là Trưởng/Phó phòng của phòng ban con (như `GP`, `AM`, `R&D`) trực thuộc Trung tâm. Chỉ được xem dữ liệu của phòng mình quản lý (Phạm vi `department`).
*   **Employee:** Mọi nhân viên khác thuộc trung tâm hoặc phòng ban con. Chỉ được thao tác và xem dữ liệu cá nhân của mình hoặc dự án được gán (Phạm vi `own` / `assigned`).

### 6.2. Kiểm tra vai trò trong code
```typescript
const deptRepo = new DepartmentRepository(context);
const role = await deptRepo.getUserTSSRole(currentUserEmail);

if (role === TSSRole.Employee) {
  // Thiết lập các bộ lọc giới hạn hoặc ẩn menu
}
```

### 6.3. Ràng buộc Tạo mới Nhật ký (Worklog Creation Rules)
Mọi vai trò (Manager, UnitManager, Employee) đều có quyền tạo nhật ký công việc cho bản thân, nhưng danh sách lựa chọn trong Form được lọc cố định ở Client-side (không phụ thuộc vai trò người dùng):
*   **Dự án (Projects):** Chỉ hiển thị các dự án người dùng trực tiếp làm Leader hoặc Member (được lọc tại [useWorklogFormVM.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/viewmodels/useWorklogFormVM.ts)).
*   **Kế hoạch (Plans):** Chỉ hiển thị các kế hoạch phi dự án do chính người đó tạo ra (`planRepo.current.getByCreator(email)`).

---


## 7. HỦY REQUEST KHI UNMOUNT — ABORTCONTROLLER PATTERN

Đây là pattern **bắt buộc** áp dụng trong mọi `useEffect` có gọi API. Nếu thiếu, component bị unmount giữa chừng sẽ cố gắng `setState` trên component đã bị hủy, gây cảnh báo React và tiêu tốn băng thông không cần thiết.

### 7.1. Pattern chuẩn trong ViewModel

```typescript
// 1. Callback nhận signal (KHÔNG tạo AbortController trong callback)
const load = React.useCallback(async (signal?: AbortSignal) => {
  setLoading(true);
  setError(null);
  try {
    const data = await service.getData(signal);        // truyền signal xuống
    if (signal?.aborted) return;                        // bảo vệ sau await dài
    setData(data);
  } catch (err: any) {
    if (err?.name === "AbortError") return;             // im lặng — không phải lỗi
    logger.error("load error:", err);
    setError(err?.message ?? "Tải dữ liệu thất bại.");
  } finally {
    if (!signal?.aborted) setLoading(false);           // không gọi setState nếu đã hủy
  }
}, [/* dependencies */]);

// 2. useEffect tạo AbortController và cleanup
React.useEffect(() => {
  const controller = new AbortController();
  void load(controller.signal);
  return () => controller.abort();                      // cleanup = hủy request
}, [load]);
```

### 7.2. Thread signal xuyên suốt các tầng

Signal phải được truyền từ ViewModel → Service → Repository → `fetchWithRetryAndTimeout`:

```
useEffect  →  load(signal)
               → service.getProjectsByScope(email, scope, signal)
                 → repo.getProjectsByScope(scope, email, depts, signal)
                   → repo.getAll(signal)
                     → getAllItems(listTitle, options, signal)
                       → fetchCollection(endpoint, signal)
                         → fetchData(endpoint, errorMsg, signal)
                           → fetchWithRetryAndTimeout(..., signal)
```

> [!IMPORTANT]
> Tất cả tham số `signal` đều khai báo là **optional** (`signal?: AbortSignal`).
> Các caller không dùng AbortController vẫn gọi bình thường mà không cần thay đổi.

### 7.3. Không log AbortError — cấm kị

```typescript
// ❌ SAI — log ra console mỗi lần user rời trang, gây nhiễu
} catch (err) {
  logger.error("getByWeek failed:", err);  // in cả AbortError
  throw err;
}

// ✅ ĐÚNG — bỏ qua AbortError, chỉ log lỗi thực sự
} catch (err: any) {
  if (err?.name === "AbortError") throw err;  // im lặng, re-throw để caller xử lý
  logger.error("getByWeek failed:", err);
  throw err;
}
```

---

## 8. CACHE TRONG RAM (IN-MEMORY CACHE) — TTL + LRU EVICTION

Áp dụng khi: dữ liệu thay đổi không thường xuyên và user thường quay lại cùng một bộ lọc (ví dụ: Worklog filter theo tuần/tháng/quý).

### 8.1. Cấu trúc cache chuẩn

```typescript
// ── Định nghĩa ngoài hook (không tạo lại mỗi render) ──────────────────────
interface ICacheEntry<T> {
  data: T;
  ts: number;               // timestamp khi lưu
}
const CACHE_TTL_MS = 60_000;       // hết hạn sau 60 giây
const CACHE_MAX_SIZE = 20;         // tối đa 20 entries

// ── Bên trong hook (useRef — tồn tại suốt vòng đời component) ─────────────
const cacheRef = React.useRef<Map<string, ICacheEntry<T>>>(new Map());
```

### 8.2. Eviction chiến lược FIFO (First-In First-Out)

```typescript
function setCache<T>(cache: Map<string, ICacheEntry<T>>, key: string, data: T): void {
  // Evict entry cũ nhất nếu đầy
  if (cache.size >= CACHE_MAX_SIZE) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { data, ts: Date.now() });
}

function getCache<T>(cache: Map<string, ICacheEntry<T>>, key: string): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    cache.delete(key);   // xóa nếu hết hạn
    return undefined;
  }
  return entry.data;
}
```

### 8.3. Cache key bao gồm toàn bộ context xác định dữ liệu

```typescript
// Phải bao gồm TẤT CẢ biến ảnh hưởng đến dữ liệu trả về
function buildCacheKey(
  mode: "week" | "month" | "quarter" | "year",
  week: number, year: number, month: number, quarter: number,
  role: string, email: string, deptCode: string,
): string {
  return [mode, year, week, month, quarter, role, email, deptCode].join("|");
}
```

> [!NOTE]
> Cache với `useRef` lưu trong **RAM của tab trình duyệt hiện tại**.
> Khi F5 hoặc đóng tab, cache bị xóa — đây là hành vi mong muốn.
> Không dùng `localStorage`/`sessionStorage` vì dữ liệu SharePoint cần quyền truy cập và có thể thay đổi liên tục.

### 8.4. Ví dụ ứng dụng trong Worklog filter

```typescript
const loadWorklogProjectIds = React.useCallback(async (signal?: AbortSignal) => {
  const cacheKey = buildCacheKey(timeFilterMode, currentWeek, currentYear, ...);

  // Trả kết quả từ cache ngay nếu còn hạn
  const cached = cacheRef.current.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    setWorklogProjectIds(cached.data.ids);
    return;
  }

  // Fetch mới → lưu cache → cập nhật state
  setWorklogLoading(true);
  try {
    const worklogs = await repo.getByWeek(week, year, signal);
    if (signal?.aborted) return;
    const ids = new Set(worklogs.map(w => w.projectId));
    setCache(cacheRef.current, cacheKey, { ids });
    setWorklogProjectIds(ids);
  } catch (err: any) {
    if (err?.name === "AbortError") return;
    logger.error("load worklog ids failed:", err);
  } finally {
    if (!signal?.aborted) setWorklogLoading(false);
  }
}, [/* filter deps */]);
```

---

## 9. TẢI DỮ LIỆU SONG SONG — PROMISE.ALL ĐỂ WARM CACHE

Khi một tác vụ (`getProjects`) cần dữ liệu phụ thuộc (`getCategories`) ở bước sau, nên tải song song để tận dụng thời gian chờ mạng. Dữ liệu phụ không cần đợi — chỉ cần "warm cache" trước.

### 9.1. Pattern song song (thay vì tuần tự)

```typescript
// ❌ TUẦN TỰ — tổng thời gian = T_projects + T_categories
const items = await getAllItems(LIST_TITLE, options);
const categories = await categoryRepo.getAll();  // chờ sau khi projects xong

// ✅ SONG SONG — tổng thời gian = max(T_projects, T_categories)
const [items] = await Promise.all([
  getAllItems(LIST_TITLE, options, signal),
  categoryRepo.getAll().catch(() => {}),   // .catch() để không làm hỏng Promise.all
]);
```

> [!TIP]
> `.catch(() => {})` trên tác vụ phụ là cố ý: nếu category fetch thất bại, dự án vẫn load được. Không truyền signal vào category (category có cache riêng, không cần hủy).

### 9.2. Hai pattern bảo vệ Race Condition

Dự án TSS dùng **2 pattern khác nhau** tùy từng ngữ cảnh:

| Pattern | Khi dùng | Ưu điểm |
|---|---|---|
| **AbortController + signal** | `useEffect` tự động re-run theo deps | Cancel được network request thực sự |
| **requestId (generation counter)** | Hàm `load(force)` gọi thủ công nhiều lần | Xử lý nhiều call đồng thời, không cần ref cleanup |

```typescript
// Pattern A — AbortController (useProjectListVM)
React.useEffect(() => {
  const controller = new AbortController();
  void load(controller.signal);
  return () => controller.abort();
}, [load]);

// Pattern B — requestId (useHomePageVM)
const requestId = ++currentRequestIdRef.current;
// ... sau mỗi await:
if (currentRequestIdRef.current !== requestId) return;
```

---

## 10. CÁC DỊCH VỤ NỀN CHỜ KÍCH HOẠT (PHASE 2/3)

> [!NOTE]
> **Trạng thái tích hợp:** Các dịch vụ `PowerAutomateEmailService.ts` (gửi email tự động) và `FirebaseSignalService.ts` (truyền tín hiệu thời gian thực) đã được xây dựng sẵn phần khung lõi nhưng **chưa được gọi sử dụng** tại bất kỳ component nào trong Phase 1. Trạng thái hoạt động của chúng được ghi nhận là "Chờ kích hoạt ở Phase 2/3". Các developer cần tham chiếu tài liệu kiến trúc [tss_architecture_guide.md](file:///d:/CTIN-TSS/ctin-tss/docs/architecture/tss_architecture_guide.md#L424) để biết kế hoạch tích hợp cụ thể.

---

## 11. TRẠNG THÁI CÁC PHÂN HỆ XUẤT BÁO CÁO EXCEL (EXCEL EXPORTS STATUS)

> [!WARNING]
> **Trạng thái hoạt động của các file xuất báo cáo Excel:**
> *   [ExcelExportService.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/reports/services/ExcelExportService.ts) (phân hệ xuất báo cáo tháng/dashboard tổng hợp) hiện đang **tạm hoãn (pending) và đã được khóa/không sử dụng** trong giao diện hiện tại.
> *   Chức năng xuất báo cáo Excel hoạt động chính thức và quan trọng nằm toàn bộ tại phân hệ quản lý dự án: [ProjectExportService.ts](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectExportService.ts) (bao gồm xuất danh sách dự án [exportProjects](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectExportService.ts#L69-L240), ma trận nỗ lực [exportProjectEffortMatrix](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectExportService.ts#L242-L624), và nhật ký chi tiết [exportDetailedWorklogs](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/services/ProjectExportService.ts#L628-L812)).
> *   Dịch vụ này được gọi từ trang danh sách dự án [ProjectListPage](file:///d:/CTIN-TSS/ctin-tss/src/features/projects/pages/listPage/ListPage.tsx). Khi đọc và chỉnh sửa code liên quan đến xuất báo cáo Excel, tuyệt đối chỉ tập trung vào phân hệ dự án này.


