# ADM Domain / Chuyên môn / Công nghệ — Kế hoạch Phase 1B

**Mục tiêu:** Hoàn thiện lát dọc CRUD ADM cho cây `Domain → Specialization → Technology` trên ba SharePoint list đã provision và seed. Điều phối HTKT/System Admin có thể xem, tạo, sửa, ngừng/kích hoạt, xem lịch sử thay đổi; không có Ticket, capability matrix hoặc Team Scope trong phạm vi này.

**Kiến trúc:** `AdmHubPage → TaxonomyManagementPanel / ViewModel → AdmTaxonomyService → IAdmTaxonomyRepository → SharePoint`. Repository là nơi duy nhất biết tên list/internal field. Policy thuần xử lý uniqueness, quan hệ cha-active và chặn ngừng bản ghi còn con active. Component chỉ hiển thị state/contract từ ViewModel, không gọi SharePoint trực tiếp.

**Quyết định đã duyệt:**

- Thêm tab ADM `Danh mục chuyên môn`; nhãn UI thuần Việt dùng `Lĩnh vực`, `Chuyên môn`, `Công nghệ`. `Domain` chỉ là tên kỹ thuật/model/list.
- Tái dùng `adm.team.manage`; không tạo quyền mới hoặc mutate dữ liệu `TSS_PermissionActions`/tập quyền hiện có.
- Mã nhập khi tạo, sau đó không đổi và không tái sử dụng; không hard-delete record.
- Domain/Chuyên môn chỉ được ngừng khi không còn con active; tạo/sửa Chuyên môn/Công nghệ luôn đòi cha active.
- Audit dùng `AuditHistoryPanel`/SharePoint version history đã được dùng trong ADM; lỗi đọc audit phải hiển thị retry, không làm lỗi CRUD.

## Ràng buộc

- Ba list đã có trên SharePoint và seed production đã hoàn tất. Không chạy migration schema, seed helper hay ghi trực tiếp vào SharePoint trong task này.
- Không sửa `src/core`; tái dùng `ListRepository`, `ConfirmDialog`, `PageState`, `AuditHistoryPanel` và Fluent UI v8 hiện có.
- Queries lookup bắt buộc `$select=.../Id,.../Title` và `$expand`; writes lookup dùng `DomainIdId` / `SpecializationIdId` là ID số.
- Dùng pagination của `ListRepository`; không đặt `$top >= 5000`.
- Code unique được kiểm tra case-insensitive ở service và vẫn để SharePoint unique index là hàng rào cuối.
- UI có loading/error retry/empty, validation tại field và summary form; breakpoint mobile `<=768`, tablet `769–1024`, desktop `>=1025`; control icon-only phải có accessible name.
- Không thay đổi các file worktree bẩn ngoài phạm vi Phase 1B.

## File map

### Tạo mới

- `src/features/supportOrganization/domain/models/AdmTaxonomy.ts`
- `src/features/supportOrganization/domain/policies/AdmTaxonomyPolicy.ts`
- `src/features/supportOrganization/repositories/IAdmTaxonomyRepository.ts`
- `src/features/supportOrganization/repositories/SharePointAdmTaxonomyRepository.ts`
- `src/features/supportOrganization/repositories/mocks/AdmTaxonomyRepositoryMock.ts`
- `src/features/supportOrganization/services/AdmTaxonomyService.ts`
- `src/features/supportOrganization/ui/viewModels/AdmTaxonomyViewModel.ts`
- `src/features/supportOrganization/ui/components/AdmTaxonomyManagementPanel.tsx`
- `src/features/supportOrganization/ui/components/AdmTaxonomyFormDialog.tsx`
- `test/features/supportOrganization/domain/AdmTaxonomyPolicy.test.ts`
- `test/features/supportOrganization/repositories/SharePointAdmTaxonomyRepository.test.ts`
- `test/features/supportOrganization/services/AdmTaxonomyService.test.ts`
- `test/features/supportOrganization/ui/AdmTaxonomyViewModel.test.ts`

### Chỉnh sửa có chủ đích

- `src/features/supportOrganization/pages/AdmHubPage.tsx` — compose repository/service theo datasource và render tab mới khi có `adm.team.manage`.
- `test/features/supportOrganization/pages/AdmHubPage.test.tsx` — bổ sung quyền/tab/visibility nếu test hiện hữu có cover ADM hub.

## Các bước triển khai và kiểm thử

### 1. Khóa domain contract và policy

1. Viết test cho danh mục domain model/draft và các policy:
   - `DomainCode`, `SpecializationCode`, `TechnologyCode` whitespace/case-insensitive là trùng.
   - child create/update không nhận parent inactive hoặc parent không tồn tại.
   - deactivate Domain bị chặn khi có Specialization active; deactivate Specialization bị chặn khi có Technology active.
   - Reactivate child vẫn yêu cầu parent active.
2. Tạo `AdmTaxonomy.ts` với immutable record (`id`, code, title, description, sortOrder, isActive) và parent ID cho hai loại con; tạo draft không cho set code khi update.
3. Implement policy thuần trả message tiếng Việt để service/UI dùng được.

**Kiểm tra:**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/AdmTaxonomyPolicy.test.ts --runInBand
```

### 2. Repository thật và mock theo SharePoint contract

1. Viết repository test cho select/expand, map nullable description/sort order/status, `DomainIdId`/`SpecializationIdId`, và lỗi list title/config.
2. Implement `IAdmTaxonomyRepository` gồm `getSnapshot`, create/update domain/specialization/technology.
3. SharePoint repository dùng đúng list `TSS_Domains`, `TSS_Specializations`, `TSS_Technologies`, `getAllItems`, `addItem`, `updateItem`; create/update không bao giờ chỉnh mã của record có sẵn.
4. Mock repository có dữ liệu cây nhỏ, deterministic và clones dữ liệu trả về để test không làm rò state.

**Kiểm tra:**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/repositories/SharePointAdmTaxonomyRepository.test.ts --runInBand
```

### 3. Service có RBAC và business validation

1. Viết test service chứng minh mọi read/write cần `adm.team.manage`; service không uỷ thác việc kiểm tra quyền cho React.
2. Tải snapshot đúng một lần cho validation mỗi mutation; check code unique trước persistence.
3. Apply policy cha-active/child-active. Khi repository unique index trả lỗi conflict, chuyển thành thông báo nghiệp vụ rõ ràng.
4. `setActive` là update `IsActive`, không xóa item; service trả record mới để ViewModel cập nhật UI.

**Kiểm tra:**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/services/AdmTaxonomyService.test.ts --runInBand
```

### 4. ViewModel và UI CRUD responsive

1. Viết test ViewModel: initial loading, retry after load error, empty state, mở form tạo/sửa, mutation failure, reload sau save/status change.
2. Dựng `AdmTaxonomyManagementPanel` với Pivot ba nhóm, thanh tìm kiếm/status, DetailsList và action rõ nhãn.
3. Form dialog: label visible, summary lỗi; lựa chọn cha là dropdown active; code chỉ editable lúc tạo; nút save disabled/loading; button ngừng/kích hoạt confirmation.
4. Cài layout grid desktop, co bảng tablet, card/stack mobile; không dựa chỉ vào màu để báo trạng thái. Cả control icon-only phải có `ariaLabel`.
5. Tích hợp `AuditHistoryPanel`: mở lịch sử bằng list title/item id đúng, dictionary field tiếng Việt và retry audit. Dù audit lỗi vẫn không ảnh hưởng load/edit taxonomy.

**Kiểm tra:**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/ui/AdmTaxonomyViewModel.test.ts --runInBand
```

### 5. Tích hợp có phạm vi hẹp vào ADM hub

1. Thêm item `Danh mục chuyên môn` chỉ khi `access.canManageTeams`.
2. Compose repository thật/mock và `AdmTaxonomyService` bằng cùng `access`, `context`, `isSharePointLive` hiện có; không đổi logic tab hiện hữu.
3. Render panel chỉ tại `?tab=taxonomy`; layout/shared PageState của hub tiếp tục xử lý quyền và lỗi access toàn trang.
4. Cập nhật test hub nếu file test đang tồn tại; kiểm tra user không có quyền không thấy/không deep-link vào tab.

### 6. Quality gate

1. Chạy focused suites liên quan theo thứ tự policy → repository → service → UI/hub.
2. Chạy TypeScript/build check phù hợp nếu focused test qua.
3. Đối chiếu diff chỉ gồm file Phase 1B và plan này; không git add/commit/push.

**Lệnh xác minh dự kiến:**

```powershell
.\node_modules\.bin\jest test/features/supportOrganization/domain/AdmTaxonomyPolicy.test.ts test/features/supportOrganization/repositories/SharePointAdmTaxonomyRepository.test.ts test/features/supportOrganization/services/AdmTaxonomyService.test.ts test/features/supportOrganization/ui/AdmTaxonomyViewModel.test.ts --runInBand
npm run build
```

## Bàn giao

- Không xem local schema snapshot cũ là bằng chứng live mới; code chỉ dùng internal names đã khóa trong contract và production lists đã xác nhận.
- Cần UAT trực tiếp trên SharePoint cho version history/audit, các trường hợp deactivate có con active, và layout tại 375/768/1024/1440px sau khi build.
