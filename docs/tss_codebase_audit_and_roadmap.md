# Rà soát Codebase và Roadmap Tổng thể CTIN-TSS

> Ngày rà soát: 16/07/2026  
> Phạm vi: `src/core`, `src/features`, `src/webparts`, test, build và cấu hình môi trường.

## 1. Mục tiêu tài liệu

Tài liệu này cung cấp:

- Bức tranh tổng thể về cách codebase TSS đang được tổ chức.
- Những điểm đang làm tốt và nên giữ lại.
- Các vấn đề kỹ thuật, bảo mật và vận hành cần xử lý.
- Roadmap triển khai theo mức độ ưu tiên.
- Đầu ra và tiêu chí hoàn thành cho từng giai đoạn.

Tài liệu không đề xuất viết lại toàn bộ hệ thống. Hướng phù hợp là cải tiến từng phần, có test bảo vệ và giữ hệ thống hoạt động trong suốt quá trình.

---

## 2. Tóm tắt điều hành

TSS có nền kiến trúc khá tốt:

- Tổ chức theo feature.
- Sử dụng React Context và ViewModel hook.
- Có Service Layer và Repository Pattern.
- Có lớp hạ tầng SharePoint dùng chung.
- Đã tách giao diện desktop/mobile ở nhiều màn hình.
- Phân quyền được xác định động từ cơ cấu phòng ban.

Những rủi ro cần ưu tiên:

1. Cơ chế `mockUser` có điều kiện nhận diện môi trường quá rộng.
2. Test pipeline hiện không chạy được test nào.
3. Test còn tham chiếu feature `assignProjectCode` không tồn tại trong source.
4. `.env` và `.env.staging` đang được Git theo dõi và chứa URL kích hoạt Power Automate.
5. Build staging/production tự sửa manifest và package config đang được Git quản lý.
6. Một số Page, Service và Repository đã quá lớn.
7. Ranh giới giữa View, ViewModel, Service và Repository chưa được tuân thủ hoàn toàn.
8. Dependency giữa Projects, Reports, Categories, Plans và Home đang chồng chéo.
9. Cách escape giá trị OData chưa thống nhất.
10. Chưa có CI gate đầy đủ cho typecheck, test, lint và build.

Thứ tự xử lý khuyến nghị:

```text
Bảo mật production
→ Khôi phục test/build
→ Ổn định ranh giới kiến trúc
→ Tách các file lớn
→ Chuẩn hóa data layer
→ Mở rộng test
→ Tối ưu hiệu năng và deployment
```

---

## 3. Quy mô codebase

Số liệu tại thời điểm rà soát:

| Khu vực | Số file | Dòng TypeScript/TSX |
|---|---:|---:|
| `src/core` | 195 | khoảng 11.800 |
| `src/features` | 243 | khoảng 34.500 |
| `src/webparts` | 8 | khoảng 440 |
| `test` | 17 | khoảng 2.500 |

Các feature chính:

```text
src/features/
├── categories/   Quản lý danh mục
├── home/         Trang chủ và dashboard
├── layout/       Header, sidebar và breadcrumb
├── plans/        Quản lý kế hoạch
├── projects/     Quản lý dự án
├── reports/      Nhật ký công việc và báo cáo
└── systemSync/   Import và đồng bộ dữ liệu
```

Các file lớn nhất:

| File | Số dòng xấp xỉ |
|---|---:|
| `projects/pages/listPage/ListPage.tsx` | 2.214 |
| `home/components/widgets/ManagerReportWidget/ManagerReportWidget.tsx` | 1.662 |
| `projects/pages/detailPage/DetailPage.tsx` | 1.565 |
| `reports/pages/listPage/ListPage.tsx` | 1.236 |
| `projects/services/ProjectExportService.ts` | 1.044 |
| `reports/pages/listPage/desktop/WorklogListDesktop.tsx` | 937 |
| `systemSync/services/SyncExecutionService.ts` | 882 |
| `projects/repositories/ProjectRepository.ts` | 861 |

---

## 4. Kiến trúc hiện tại

Luồng kiến trúc tiêu chuẩn được định hướng như sau:

```text
Page / Component
       ↓
ViewModel hook
       ↓
Service
       ↓
Repository
       ↓
ListRepository / SharePointRepository
       ↓
SharePoint REST API
```

### 4.1. Vai trò của từng tầng

#### Page và Component

- Render giao diện.
- Nhận state và handler.
- Điều phối các component nhỏ.
- Không nên tự gọi SharePoint Repository.

#### ViewModel

- Quản lý state, loading và error.
- Xử lý `useEffect`, `useCallback` và lifecycle.
- Gọi Service.
- Cung cấp dữ liệu và handler cho UI.

#### Service

- Chứa quy tắc nghiệp vụ.
- Kiểm tra quyền và validation.
- Điều phối nhiều Repository.
- Không chứa JSX hoặc thao tác DOM.

#### Repository

- Giao tiếp SharePoint REST API.
- Xây dựng OData query.
- Map dữ liệu SharePoint sang model.
- Không hiển thị toast hoặc quản lý UI state.

### 4.2. Điểm đang làm tốt

- Feature có Model, Repository, Service, ViewModel và Context tương đối rõ.
- Có path alias `@core`, `@features`, `@config`.
- Có `AbortController` ở một số luồng dữ liệu.
- Có cache trong RAM cho các truy vấn tốn chi phí.
- Desktop và mobile được tách riêng ở nhiều danh sách.
- Có helper dùng chung cho ngày tháng, tiền tệ, pagination và UI.
- Repository nền đã xử lý nhiều chi tiết SharePoint dùng chung.

### 4.3. Điểm chưa đồng đều

Một số UI vẫn tạo Repository trực tiếp, ví dụ:

- Project ListPage.
- Project DetailPage.
- ProjectMobileCard.
- ProjectMembersCell.
- Report ListPage.
- EmployeeWorklogPanel.

Điều này làm UI phụ thuộc trực tiếp vào SharePoint và khiến unit test khó hơn.

---

## 5. Phát hiện và mức độ ưu tiên

## 5.1. P0 — Mock user có thể bị bật ngoài ý muốn

Logic hiện tại cho phép mock khi URL chứa chuỗi `staging`:

```ts
href.indexOf("staging") > -1
```

Điều kiện này quá rộng vì chuỗi có thể xuất hiện trong query hoặc hash của URL production.

Rủi ro:

- Frontend có thể nhận diện người dùng dưới email Manager được mock.
- Request SharePoint vẫn chạy bằng tài khoản Microsoft thật.
- Nếu tài khoản thật có quyền ghi list, UI có thể cho phép thao tác nghiệp vụ vượt quá vai trò thực tế mà ứng dụng nhận diện.

Yêu cầu xử lý:

- Production build phải tắt hoàn toàn mock user.
- Dùng cờ build-time như `ENV_ALLOW_MOCK_USER`.
- Không kiểm tra toàn bộ `href`.
- Chỉ whitelist hostname staging cụ thể.
- Xác minh quyền ghi thực tế tại SharePoint Lists.

## 5.2. P0 — Test pipeline không hoạt động

Kết quả kiểm tra:

```text
Test Suites: 11 failed, 11 total
Tests:       0 total
```

Lỗi xảy ra trước khi test chạy:

```text
TypeError: globsToMatcher is not a function
```

Dependency đang xung đột:

```text
ts-jest 29
jest 29
jest-util 25 từ toolchain SPFx
```

Ngoài ra, nhiều test đang import `src/features/assignProjectCode`, nhưng feature này không còn tồn tại trong `src/features`.

## 5.3. P0 — Quản lý cấu hình và thông tin nhạy cảm

`.env` và `.env.staging` đang được Git theo dõi. Các file chứa:

- Site URL.
- Solution/WebPart ID.
- Teams App ID.
- Power Automate trigger URL.

Power Automate trigger URL nên được coi là thông tin nhạy cảm. Nếu repository đã được chia sẻ vượt ngoài nhóm tin cậy, cần thay trigger URL.

Build task còn tự cập nhật:

- `config/package-solution.json`.
- `src/webparts/tss/TssWebPart.manifest.json`.

Điều này làm tăng khả năng đóng gói staging bằng ID production hoặc ngược lại.

## 5.4. P1 — File quá lớn và nhiều trách nhiệm

Project ListPage hiện xử lý:

- Desktop và mobile.
- Search và filter.
- Session storage.
- Department loading.
- Project panel.
- Worklog report.
- Project sync.
- Export Excel.
- Pagination.
- Swipe gesture.

Hậu quả:

- Khó review.
- Khó test riêng từng hành vi.
- Thay đổi nhỏ có nguy cơ gây regression lớn.
- Dependency của hook dễ bị thiếu.
- Logic nghiệp vụ bị trộn với JSX và style.

## 5.5. P1 — Dependency chéo giữa các feature

Quan hệ hiện tại có dạng:

```text
Projects → Reports
Reports → Projects
Reports → Plans
Projects → Categories
Categories → Projects + Reports + Plans
Home → nhiều feature
```

Projects và Reports đang phụ thuộc hai chiều. Một số thành phần dùng chung đang nằm trong Reports như `WeekHelper`, `IWorklog` và `WeekSelector`.

## 5.6. P1 — OData escaping chưa thống nhất

Một số repository escape dấu nháy đơn, nhưng một số truy vấn email vẫn ghép trực tiếp vào `$filter`.

Mọi string đưa vào OData cần đi qua cùng một helper để tránh:

- Query lỗi với dữ liệu đặc biệt.
- Logic escape không đồng nhất.
- Rủi ro injection vào biểu thức OData.

## 5.7. P2 — Type safety

Có khoảng 164 vị trí chứa từ khóa `any`. Một phần là generic mặc định trong repository, phần khác nằm ở error, SDK context và payload động.

Nên ưu tiên loại bỏ `any` tại các ranh giới:

- SharePoint response.
- Service payload.
- Import/export parser.
- Error handling.
- Context và component props.

## 5.8. P2 — Logging

Có khoảng 40 lệnh `console.log`, `console.error` hoặc `console.warn`.

Nên chuẩn hóa bằng logger chung:

- Có cấp độ log.
- Tắt debug trong production.
- Tránh log email hoặc dữ liệu nhạy cảm không cần thiết.
- Phân biệt thông báo người dùng và thông tin kỹ thuật.

## 5.9. P2 — Package manager và CI

Repository đang có cả:

```text
package-lock.json
pnpm-lock.yaml
```

Điều này có thể tạo dependency tree khác nhau giữa máy phát triển và CI.

Chưa thấy pipeline CI bắt buộc cho:

- TypeScript.
- Lint.
- Unit test.
- Build.
- Secret scan.
- Kiểm tra package identity.

---

## 6. Roadmap triển khai

## Phase 0 — Khóa rủi ro production

**Thời lượng dự kiến:** 1–2 ngày.

### Công việc

- [ ] Thêm `ENV_ALLOW_MOCK_USER`.
- [ ] Đặt production thành `false`.
- [ ] Chỉ cho mock trên localhost, workbench development hoặc hostname staging whitelist.
- [ ] Bỏ hoàn toàn điều kiện `href.includes("staging")`.
- [ ] Khi không phải Manager, reset hoặc bỏ qua `filters.department` đã lưu trong session.
- [ ] Rà quyền ghi của Employee, UnitManager và Manager trên SharePoint Lists.
- [ ] Di chuyển hoặc thay Power Automate trigger URL nếu có nguy cơ đã lộ.
- [ ] Kiểm tra production bundle không chứa đường kích hoạt mock.

### Tiêu chí hoàn thành

- Production không thể kích hoạt `mockUser` bằng query hoặc hash.
- User không có quyền không thể ghi dữ liệu bằng cách gọi code trực tiếp.
- Đổi mock Manager sang UnitManager không còn filter phòng ban ngầm.
- Mock staging vẫn sử dụng được.

---

## Phase 1 — Khôi phục test và build

**Thời lượng dự kiến:** 2–4 ngày.

### Công việc

- [ ] Chọn một package manager duy nhất.
- [ ] Căn chỉnh phiên bản Jest, ts-jest và dependency SPFx.
- [ ] Xóa hoặc chuyển test `assignProjectCode` sang repository chứa source tương ứng.
- [ ] Không bỏ qua lỗi module `2305/2307` toàn cục.
- [ ] Thêm script `typecheck`.
- [ ] Thêm script `test:ci`.
- [ ] Thêm script `verify`.
- [ ] Tạo ESLint config tương thích SPFx.
- [ ] Làm build không sửa trực tiếp file source đang tracked.

### Scripts mục tiêu

```json
{
  "typecheck": "tsc --noEmit",
  "test:ci": "jest --runInBand",
  "verify": "npm run typecheck && npm run test:ci"
}
```

### Tiêu chí hoàn thành

- Test chạy thật và có số test pass/fail.
- Không còn test import source không tồn tại.
- Typecheck, test và build staging chạy lặp lại được.
- Cài đặt từ lockfile tạo cùng dependency tree.

---

## Phase 2 — Chuẩn hóa ranh giới kiến trúc

**Thời lượng dự kiến:** 5–8 ngày.

### Mục tiêu

```text
core/domain
    ↑
features
    ↑
webpart composition root
```

### Công việc

- [ ] Chuyển `WeekHelper` sang shared domain phù hợp.
- [ ] Xác định model Worklog nào cần đặt ở shared domain.
- [ ] Chuyển `WeekSelector` sang core UI nếu nhiều feature sử dụng.
- [ ] Không tạo Repository trong Page/Component.
- [ ] Đưa department loading vào ViewModel hoặc hook riêng.
- [ ] Chuẩn hóa public API qua `index.ts`.
- [ ] Xóa Repository deprecated trong Reports.
- [ ] Thiết lập quy tắc import giữa các feature.

### Tiêu chí hoàn thành

- Không còn dependency vòng Projects ↔ Reports.
- Không còn `new XxxRepository()` trong Page.
- Cross-feature import đi qua public API hoặc shared domain.

---

## Phase 3 — Tách các hotspot

**Thời lượng dự kiến:** 10–15 ngày, chia thành nhiều PR nhỏ.

### 3.1. Project ListPage

Cấu trúc đề xuất:

```text
projects/pages/listPage/
├── ListPage.tsx
├── hooks/
│   ├── useProjectFilters.ts
│   ├── useProjectDepartments.ts
│   ├── useProjectListReturnState.ts
│   └── useProjectPanel.ts
├── components/
│   ├── ProjectToolbar.tsx
│   ├── ProjectFilterCallout.tsx
│   └── ProjectPanel.tsx
├── desktop/
├── mobile/
└── panels/
```

Mục tiêu:

- `ListPage.tsx` còn khoảng 300–500 dòng.
- Bộ lọc phòng ban nằm trong hook filter.
- Session storage có test riêng.
- Toolbar không chứa logic truy cập dữ liệu.

### 3.2. Project DetailPage

Tách thành:

- Permission resolver.
- Project metadata.
- History panel.
- Report panel.
- Action toolbar.

### 3.3. Reports ListPage

Tách thành:

- Query/filter state.
- Form panel.
- Employee worklog panel.
- Export actions.
- Desktop/mobile orchestration.

### 3.4. ManagerReportWidget

Tách theo từng loại báo cáo hoặc biểu đồ, không để một widget điều phối toàn bộ dashboard.

### 3.5. Export và Sync

Tách `ProjectExportService`:

```text
ProjectListExporter
ProjectMatrixExporter
DetailedWorklogExporter
ExportWorkbookStyler
```

Tách `SyncExecutionService`:

```text
EmployeeSyncService
ProjectSyncService
ReportSyncService
SyncBatchExecutor
```

### Tiêu chí hoàn thành

- Không có Page/Component vượt khoảng 700–800 dòng.
- Mỗi hook/service có một trách nhiệm chính.
- Có regression test trước và sau mỗi lần tách.

---

## Phase 4 — Chuẩn hóa data layer và phân quyền

**Thời lượng dự kiến:** 5–8 ngày.

### Công việc

- [ ] Tạo helper `escapeODataString` dùng toàn hệ thống.
- [ ] Tạo builder cho `eq`, `and`, `or` và filter chunk.
- [ ] Không ghép trực tiếp dữ liệu người dùng vào OData.
- [ ] Truyền `AbortSignal` từ ViewModel đến Repository.
- [ ] Chuẩn hóa paging và chunking.
- [ ] Rà optimistic concurrency/ETag.
- [ ] Tạo authorization policy cho Project, Worklog và Category.
- [ ] Rà SharePoint permissions thực tế.
- [ ] Chuẩn hóa lịch sử create/update/delete.

### Tiêu chí hoàn thành

- 100% string OData được escape.
- Request bị hủy không được log như lỗi hệ thống.
- Thao tác ghi có kiểm tra quyền nghiệp vụ.
- Quyền SharePoint không phụ thuộc vào việc ẩn nút UI.

---

## Phase 5 — Xây dựng test pyramid

**Thời lượng dự kiến:** 8–12 ngày ban đầu.

### Unit test ưu tiên

- [ ] Role và scope mapping.
- [ ] Project permission.
- [ ] Department filter.
- [ ] Project code generation.
- [ ] Worklog validation.
- [ ] Week/month/quarter calculation.
- [ ] Category cascading cleanup.
- [ ] OData escaping.
- [ ] Export data transformation.

### ViewModel test

- [ ] Loading, error và abort.
- [ ] Apply, clear và restore filter.
- [ ] Create, update và delete.
- [ ] Chuyển role hoặc mock user.
- [ ] Race condition giữa nhiều request.

### Component test

- [ ] Desktop/mobile filter.
- [ ] Permission-based visibility.
- [ ] Form validation.
- [ ] Loading, empty và error state.
- [ ] Keyboard accessibility.

### Mục tiêu độ phủ ban đầu

- Khoảng 80% cho Service và utility quan trọng.
- Khoảng 70% cho ViewModel.
- Smoke test cho Page chính.
- 100% quy tắc phân quyền quan trọng có test.

---

## Phase 6 — Hiệu năng và UX

**Thời lượng dự kiến:** 5–8 ngày.

### Công việc

- [ ] Đo thời gian tải theo từng vai trò.
- [ ] Đếm request SharePoint trên từng màn hình.
- [ ] Loại request nhân viên/phòng ban trùng lặp.
- [ ] Cache department tree theo TTL phù hợp.
- [ ] Kiểm tra cache key chứa đủ role, email và kỳ thời gian.
- [ ] Giảm render lại của bảng lớn.
- [ ] Đánh giá virtualisation cho danh sách lớn.
- [ ] Chuẩn hóa breakpoint responsive.
- [ ] Di chuyển inline style sang SCSS module.
- [ ] Kiểm tra label, focus và keyboard.
- [ ] Chuẩn hóa loading, empty, error và retry state.

### Tiêu chí hoàn thành

- Có baseline đo trước và sau tối ưu.
- Không tải trùng department tree trong cùng một màn hình.
- Mobile không tràn toolbar hoặc filter.
- Pagination và filter ổn định với dữ liệu lớn.

---

## Phase 7 — Chuẩn hóa deployment

**Thời lượng dự kiến:** 3–5 ngày.

### Công việc

- [ ] Không để staging build sửa manifest production.
- [ ] Sinh config vào thư mục tạm.
- [ ] Validate solution ID, WebPart ID và target site trước khi package.
- [ ] Package staging và production không ghi đè nhau.
- [ ] Thêm CI typecheck, lint, test, build và secret scan.
- [ ] Gắn version/build number vào ứng dụng.
- [ ] Tạo release checklist.
- [ ] Tạo rollback checklist.
- [ ] Có smoke test sau deploy.

### Pipeline mục tiêu

```text
Install
→ Typecheck
→ Lint
→ Unit test
→ Build
→ Secret scan
→ Package artifact
```

---

## 7. Kế hoạch theo tuần

### Tuần 1

- Khóa mock user khỏi production.
- Rà và xử lý secrets.
- Sửa Jest.
- Chọn package manager.

### Tuần 2

- Thêm CI cơ bản.
- Ổn định build staging/production.
- Viết test permission và department filter.

### Tuần 3–4

- Tách Project ListPage.
- Đưa Repository ra khỏi UI.
- Tách shared Week/Worklog domain.

### Tuần 5–6

- Tách Reports ListPage.
- Tách Project DetailPage.
- Chuẩn hóa OData và data layer.

### Tuần 7 trở đi

- Tách Manager dashboard.
- Tách Export và Sync service.
- Tối ưu hiệu năng.
- Mở rộng regression test.

---

## 8. Thứ tự ưu tiên khi nguồn lực hạn chế

Nếu không thể làm toàn bộ roadmap ngay, thực hiện theo thứ tự:

1. Khóa `mockUser` khỏi production.
2. Xử lý Power Automate trigger URL và `.env`.
3. Làm Jest chạy được.
4. Viết test permission và department filter.
5. Ổn định staging/production build.
6. Tách Project ListPage.
7. Chuẩn hóa OData.
8. Tách Reports, dashboard, export và sync sau.

---

## 9. Nguyên tắc thực hiện roadmap

- Không refactor toàn bộ trong một PR.
- Mỗi PR chỉ tập trung một mục tiêu rõ ràng.
- Viết regression test trước khi tách logic quan trọng.
- Không thay đổi hành vi nghiệp vụ trong PR chỉ nhằm di chuyển code.
- Đo hiệu năng trước khi tối ưu.
- Mọi thay đổi quyền phải test ít nhất ba vai trò: Manager, UnitManager và Employee.
- Mọi build phải xác định rõ staging hay production trước khi sinh package.
- Không coi việc ẩn nút trên frontend là một biện pháp bảo mật.

---

## 10. Definition of Done tổng thể

Roadmap được xem là hoàn thành khi:

- Production không có đường kích hoạt mock user.
- Secrets không nằm trong source được commit.
- Typecheck, lint, test và build chạy tự động trong CI.
- Không còn test tham chiếu source đã bị xóa.
- Không còn dependency vòng giữa các feature chính.
- Page không gọi Repository trực tiếp.
- Các Page lớn đã được tách thành component/hook có trách nhiệm rõ.
- OData escaping được dùng thống nhất.
- Quy tắc phân quyền quan trọng có test.
- Staging và production build không làm thay đổi nhầm identity của nhau.
- Có checklist release, smoke test và rollback.

---

## 11. Kết luận

TSS không cần viết lại. Codebase đã có nền feature-based và Repository/Service/ViewModel đủ tốt để tiếp tục phát triển.

Chiến lược phù hợp là:

```text
Khóa rủi ro
→ Khôi phục kiểm thử
→ Làm rõ ranh giới kiến trúc
→ Tách hotspot theo từng PR
→ Chuẩn hóa data layer
→ Tối ưu và tự động hóa deployment
```

Ưu tiên quan trọng nhất không phải làm code ngắn hơn, mà là bảo đảm production an toàn, test chạy được và mỗi thay đổi sau này có thể được kiểm chứng tự động.
