# HƯỚNG DẪN PHÁT TRIỂN SRM CỐT LÕI (SRM CORE DEVELOPMENT PATTERNS)

Tài liệu này tổng hợp 6 nhóm kỹ năng lập trình cốt lõi và các pattern code chuẩn của dự án SRM. Đây là cẩm nang kỹ thuật giúp tăng tốc độ phát triển cho các Phase tiếp theo (Phase 2 & Phase 3) và làm cơ sở cho AI Agent nắm bắt nhanh codebase.

---

## 1. GIAO TIẾP SHAREPOINT REST API (ODATA BATCH & LIMITS)

Dự án sử dụng cơ chế kết nối qua lớp cơ sở [ListRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/ListRepository.ts) kế thừa `spHttpClient` của SPFx (Không sử dụng thư viện PnP JS).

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
Khi import dữ liệu lớn (Import Hub), hệ thống sử dụng `SPHttpClientBatch` (OData batch) thông qua phương thức `addItemsInBatch` tại [ListRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/ListRepository.ts) để gom tối đa 100 requests thành một cuộc gọi API duy nhất, tránh lỗi `429 Too Many Requests`.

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
Luôn sử dụng bí danh đường dẫn đã cấu hình tại [tsconfig.json](file:///d:/CTIN-SRM/ctin-srm/tsconfig.json):
*   `@core/*` -> Hướng đến `src/core/*` (Base Repositories, Helpers, UI chung).
*   `@features/*` -> Hướng đến `src/features/*` (Các phân hệ chức năng).
*   `@config/*` -> Hướng đến `src/config/*` (File cấu hình môi trường).

---

## 3. CƠ CHẾ KHÓA TRANH CHẤP GHI (CONCURRENCY LOCKING)

SharePoint REST API không hỗ trợ cơ chế giao dịch (Database Transactions), do đó khi người dùng thực hiện lưu liên tiếp các Worklog trong một tuần, hệ thống sẽ tính toán trùng lặp trên dòng tuần `LST_Reports` (Race Condition).

### Pattern xử lý tuần tự (Promise Queue):
Sử dụng một hàng đợi bằng Promise Map dạng `aggregateLocks` định danh duy nhất theo `[Week]-[Year]-[Email]` tại [WorklogService](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/services/WorklogService.ts) để tuần tự hóa các yêu cầu cập nhật:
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

Hệ thống phân quyền SRM được xác định động dựa trên dữ liệu phòng ban từ danh sách `LST_Departments` của SharePoint thông qua [DepartmentRepository](file:///d:/CTIN-SRM/ctin-srm/src/core/repositories/DepartmentRepository.ts).

### 6.1. Quy tắc Ánh xạ Vai trò (`SRMRole`)
*   **Manager:** Email người dùng trùng khớp với trường `Manager` hoặc `DeputyManager` của phòng ban cấp Trung tâm (mặc định: `TVGP`). Có quyền xem toàn bộ dữ liệu (Phạm vi `center`).
*   **UnitManager:** Email người dùng là Trưởng/Phó phòng của phòng ban con (như `GP`, `AM`, `R&D`) trực thuộc Trung tâm. Chỉ được xem dữ liệu của phòng mình quản lý (Phạm vi `department`).
*   **Employee:** Mọi nhân viên khác thuộc trung tâm hoặc phòng ban con. Chỉ được thao tác và xem dữ liệu cá nhân của mình hoặc dự án được gán (Phạm vi `own` / `assigned`).

### 6.2. Kiểm tra vai trò trong code
```typescript
const deptRepo = new DepartmentRepository(context);
const role = await deptRepo.getUserSRMRole(currentUserEmail);

if (role === SRMRole.Employee) {
  // Thiết lập các bộ lọc giới hạn hoặc ẩn menu
}
```

---

## 7. CÁC DỊCH VỤ NỀN CHỜ KÍCH HOẠT (PHASE 2/3)

> [!NOTE]
> **Trạng thái tích hợp:** Các dịch vụ `PowerAutomateEmailService.ts` (gửi email tự động) và `FirebaseSignalService.ts` (truyền tín hiệu thời gian thực) đã được xây dựng sẵn phần khung lõi nhưng **chưa được gọi sử dụng** tại bất kỳ component nào trong Phase 1. Trạng thái hoạt động của chúng được ghi nhận là "Chờ kích hoạt ở Phase 2/3". Các developer cần tham chiếu tài liệu kiến trúc [srm_architecture_guide.md](file:///d:/CTIN-SRM/ctin-srm/docs/architecture/srm_architecture_guide.md#L424) để biết kế hoạch tích hợp cụ thể.
