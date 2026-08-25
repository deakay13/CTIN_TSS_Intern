# ADM Employee Capability Matrix — Phase 1C Design

## 1. Mục tiêu và phạm vi

Phase 1C cung cấp một lát dọc quản trị ma trận năng lực nhân sự trong ADM. Điều phối viên có thể quản lý nhiều capability có cấu trúc cho từng nhân sự, dùng dữ liệu SharePoint chính thức thay cho kỹ năng text tự do/mock.

Trong phạm vi:

- Provision additive, idempotent list `TSS_EmployeeCapabilities` qua helper riêng, dry-run mặc định và guarded apply.
- Quản lý capability theo Employee, Domain → Specialization, Region, MaxSupportLevel, CapabilityRole, Project tùy chọn, hiệu lực và trạng thái.
- Kiểm tra RBAC bằng quyền hiện hữu `adm.team.manage`; `ADM_SYS_ADMIN` tiếp tục có quyền này qua Permission Set hiện hữu.
- Ghi audit qua SharePoint version history và tái sử dụng `AuditHistoryPanel`.
- Thêm tab ADM `Ma trận năng lực` tại `/adm?tab=capabilities`.

Ngoài phạm vi:

- Không tạo Permission Action hoặc Permission Set mới.
- Không ghi/đọc `TSS_Tickets`, không sửa Ticket form, triage, routing, assign/reassign, Intake hay Reporting.
- Không import dữ liệu mock `staffSkills` lên SharePoint production.
- Không xóa các file legacy `staffSkills`; luồng capability mới không phụ thuộc vào chúng.

## 2. Requirement và contract nguồn

Thiết kế này thực thi phạm vi Phase 1C trong các nguồn đã duyệt:

- `.docs/documents/2026-08-24-adm-domain-specialization-srs-change-addendum.md`: `ADM-FR-10`, `ADM-FR-11`, `ADM-BR-09`, `ADM-BR-11`, `ADM-FL-06` và Data Contract `TSS_EmployeeCapabilities`.
- `.docs/analysis/2026-08-24-adm-domain-specialization-technology-analysis.md`: Phase 1C và thứ tự delivery `1B → 1C → 1D`.
- `docs/superpowers/specs/2026-08-24-adm-domain-specialization-gate-0-design.md`: nguyên tắc lookup, `CapabilityKey`, region và migration safety.

Data Contract mục tiêu của `TSS_EmployeeCapabilities` gồm:

- Lookup required, indexed: `EmployeeId → TSS_Employees`, `SpecializationId → TSS_Specializations`.
- Text required, unique, indexed: `CapabilityKey`.
- Choice required, indexed: `Region` (`Miền Bắc`, `Miền Trung`, `Miền Nam`, `Toàn quốc`), `MaxSupportLevel` (`L1`, `L2`, `L3`), `CapabilityRole` (`Engineer`, `SeniorEngineer`, `Support`, `DomainLead`).
- Lookup optional, indexed: `ProjectId → TSS_Projects`; trống nghĩa là `ALL`.
- `IsActive` required/indexed, `EffectiveFrom` required/indexed và `EffectiveTo` optional/indexed.

`Title` chỉ là presentation/audit field tiêu chuẩn SharePoint. Payload sẽ có Title dễ đọc nhưng không dùng Title làm khóa quan hệ hay để kiểm tra uniqueness.

## 3. Kiến trúc

Luồng chịu trách nhiệm:

`AdmHubPage → EmployeeCapabilityManagementPanel / EmployeeCapabilityViewModel → EmployeeCapabilityService → IEmployeeCapabilityRepository → SharePoint`.

### 3.1 Composition và RBAC

- `AdmHubPage` là composition root duy nhất cho repository, service và panel trong tab `capabilities`.
- Tab chỉ hiển thị/deep-link được khi `access.canManageTeams` là true.
- `EmployeeCapabilityService` nhận `IAdmActionAuthorizer` và luôn gọi `require('adm.team.manage')` trước read/write. React không tự quyết định RBAC.
- System Admin được phép qua Permission Set `ADM_SYS_ADMIN` hiện đã chứa action này. SharePoint Site Admin fallback không được dùng để cấp riêng capability access.

### 3.2 Domain và service

Domain model gồm immutable capability record/draft, constants cho Region/Level/Role và policy thuần:

- Canonicalize Region về đúng bốn choice đã duyệt.
- Tạo `CapabilityKey`: `EMP:{EmployeeId}|SP:{SpecializationCode}|RG:{Region}|ROLE:{CapabilityRole}|PRJ:{ProjectCode-or-ALL}`.
- `EffectiveTo`, nếu có, không được trước `EffectiveFrom`.
- Chỉ employee TSS active, specialization active có Domain cha active, và project hợp lệ mới được tham chiếu.
- `L3` bao hàm `L2/L1`, `L2` bao hàm `L1`; capability chỉ lưu `MaxSupportLevel` và không thay thế System Role hoặc Team MemberRole.

Identity gồm Employee, Specialization, Region, CapabilityRole và Project. Các trường identity chỉ nhập lúc tạo; khi chỉnh sửa chỉ cập nhật level, hiệu lực và trạng thái. Đổi identity được thực hiện bằng record mới để `CapabilityKey` ổn định và tránh mutation thành tổ hợp trùng.

Service tải một snapshot cần thiết cho từng mutation, kiểm tra policy/uniqueness trước persistence và chuyển lỗi unique của SharePoint thành thông báo nghiệp vụ. Tạo record với key hiện hữu bị từ chối; record inactive cùng key phải được mở/sửa đúng item hiện có, không tạo row thứ hai.

### 3.3 Repository

`IEmployeeCapabilityRepository` là ranh giới duy nhất biết tên list/internal field và cung cấp:

- Snapshot capability với lookup `EmployeeId`, `SpecializationId`, `ProjectId` đọc bằng `$select` thuộc tính con kèm `$expand`.
- Reference data: employee TSS active, Domain/Specialization active theo lineage và project dùng cho selector.
- Create/update capability, với lookup write qua `EmployeeIdId`, `SpecializationIdId`, `ProjectIdId` là numeric ID.

SharePoint repository dùng `ListRepository.getAllItems` và pagination; không đặt `$top >= 5000`. Khi hiển thị tên nhân sự, mapping ưu tiên `TSS_Employees.Title`, sau đó mới fallback thích hợp. Domain chỉ là reference/filter của Specialization, không được persist trong capability.

Mock repository mới có fixture deterministic, clone data trả về và mô phỏng uniqueness để test/ADM mock mode. Legacy `MockStaffSkillDataSource` không được dùng trong capability flow.

## 4. Migration schema

Tạo helper `.docs/knowledge/sharepoint/ADM/capabilities/migrate-adm-employee-capability-schema.js` với migration ID mới `20260825-adm-employee-capability-v1`.

- Lý do có ID riêng: Phase 1A đã dùng `20260824-adm-domain-specialization-v1` với scope cố ý chỉ gồm ba taxonomy list; không sửa hay mở rộng migration production đã hoàn tất.
- Helper kiểm tra tồn tại/metadata của `TSS_Employees`, `TSS_Specializations`, `TSS_Projects` trước khi lập kế hoạch.
- Dry-run chỉ GET. Apply đòi exact confirmation, chỉ tạo list/field/index/lookup thiếu hoặc bổ sung constraint an toàn theo contract.
- Sai field type, lookup target, requiredness, index hoặc unique không tương thích là stop condition; không rename/delete/repair destructive.
- Sau apply phải read-back list/field metadata; re-run matching contract là no-op.
- Helper được test cục bộ; chạy apply trên SharePoint là thao tác vận hành riêng, không tự động thực hiện trong implementation task.

## 5. UI và UX

Tab `Ma trận năng lực` tái dùng light operational UI, Fluent UI v8, component/hook/core UI hiện có:

- Header, reload và action `Thêm năng lực`.
- Search theo tên nhân sự/mã; filter Domain → Specialization, Region, CapabilityRole, MaxSupportLevel và trạng thái.
- Desktop/tablet dùng `DetailsList`; mobile `<=768px` dùng card/stack. Checkpoint responsive gồm 375, 768, 1024, 1440px.
- Dialog có thứ tự: Nhân sự → Lĩnh vực → Chuyên môn → Khu vực → Cấp hỗ trợ → Vai trò → Dự án tùy chọn → Hiệu lực. Lĩnh vực chỉ lọc selector. Dự án rỗng hiển thị `Áp dụng cho mọi dự án`.
- Form có visible Vietnamese labels, local validation, validation summary, disabled/loading save và error recovery/retry. Error state được announce; keyboard/focus không bị trap.
- Status luôn có text; badge pastel chỉ để hiển thị. Action button dùng Fluent primary/destructive treatment rõ, không giống badge.
- Create/update/deactivate không bị block khi audit version-history gặp lỗi; audit tự có retry.

## 6. Kiểm thử và tiêu chí hoàn tất

Các suite dự kiến:

- Migration helper: contract, dependency/read-back, dry-run, guarded apply, conflict/idempotency.
- Domain policy: key, Region/Level/Role/date rule và duplicate identity.
- SharePoint repository: list/internal field, select/expand, lookup payload, pagination, mapping Title tiếng Việt.
- Service: `adm.team.manage`, active lineage/reference, uniqueness, conflict, setActive.
- ViewModel/UI: loading/error/retry/empty, dependent selector, form validation, mutation failure, audit, responsive/card behavior.
- `AdmHubPage`: tab visibility, deep-link denial, composition mock/live.

Chạy focused Jest bằng local binary với `--runInBand`, sau đó `npm run build`. Trước khi bàn giao, dùng `git diff --name-only` và GitNexus `detect_changes` để xác nhận không có file runtime Ticket/Intake/Reporting ngoài phạm vi.

## 7. Rủi ro và giới hạn

- Snapshot schema tổng hiện có được chụp trước taxonomy list, nên migration/repository phải dựa vào live read-back hoặc metadata chính xác, không suy đoán từ snapshot cũ.
- `AdmHubPage` đang có thay đổi Phase 1B chưa commit; Phase 1C chỉ thêm đúng composition/tab cần thiết và không ghi đè các thay đổi đó.
- UAT nghiệp vụ được người dùng hoãn đến sau toàn bộ các phase. Điều này không thay thế focused test, build và schema read-back kỹ thuật của Phase 1C.
