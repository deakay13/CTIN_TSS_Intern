# Employee Capability Granularity Implementation Plan

> Execute inline using executing-plans. The user has authorized implementation; preserve the existing dirty worktree, and do not commit or deploy.

**Goal:** Save Domain-only employee capabilities and consume them consistently in team membership and Ticket assignment, with optional Specialization/Technology details.

**Architecture:** Extend ADM's domain model and persistence, keep lineage/identity rules in policies, and map explicit domain coverage through the runtime boundary into TKT's candidate DTO. The form renders rows with cascading optional detail; existing Ticket UI/ranking remains intact.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, existing Jest and browser fixture tooling.

**Spec:** `docs/superpowers/specs/2026-09-06-employee-capability-granularity-design.md`

## Global constraints

- `src/core` is read-only. No dependency, environment, packaging or Git changes.
- Preserve all existing Ticket assignment, ADM history, team-message and import changes. Baseline: `C:/Users/ASUS/AppData/Local/Temp/ctin-capability-levels-20260906-223230/baseline`.
- Domain required in UI; legacy specialization drafts may infer domain. Technology never substitutes for a missing specialization.
- Keep existing legacy specialization keys and read legacy records. Schema migration is explicit and does not backfill or delete capability items.
- Mobile <=768, tablet 769–1024, desktop >=1025; visible labels, errors, pending-submit prevention and Vietnamese text.

## Task 1 — Model, lineage, persistence and schema

Files: `domain/models/EmployeeCapability.ts`, `domain/policies/EmployeeCapabilityPolicy.ts`, `services/EmployeeCapabilityService.ts`, `repositories/SharePointEmployeeCapabilityRepository.ts` under ADM; new migration and tests under `.docs/knowledge/sharepoint/ADM/capabilities` and `test/docs/sharepoint/adm`.

- [ ] Add failing cases: `validateReferenceLineage(snapshot, { ...draft, domainId: 3, specializationId: undefined })` resolves domain; invalid/mismatching technology throws; keys for domain/spec/technology differ, old spec key stays unchanged.
- [ ] Extend draft with optional domainId/specializationId/technologyId and snapshot technology references. Resolve lineage before persistence and compare exact scope identity for duplicates.
- [ ] Persist `DomainIdId`, nullable `SpecializationIdId`/`TechnologyIdId`; read selected/expanded child IDs and preserve old inferred domains. Test mixed old/new snapshots and writes.
- [ ] Add idempotent migration for DomainId/TechnologyId and optional SpecializationId with dry-run, schema conflict rejection and verification; document deployment order. Do not execute live writes.

## Task 2 — Group and assignment eligibility

Files: ADM `TeamMemberEligibilityPolicy.ts`, `TeamMemberRoutingPolicy.ts`, `TeamRoutingCoveragePolicy.ts`, coverage model/UI and `SupportTeamViewModel.ts`; runtime `AdmTicketRoutingGateway.ts`; TKT candidate contract/policy/selection VM.

- [ ] Test a domain-only capability passes group eligibility and domain-only assignment, but fails exact specialization; expired/inactive/wrong-region records fail.
- [ ] Reuse taxonomy validity in the three ADM policies; project valid `domainIds` independently of `specializationIds`.
- [ ] Map candidate domains at runtime; TKT `filterAssignmentCandidates` accepts direct domain coverage only when specialization is absent. Employee-first domain options use the same coverage.
- [ ] Display domain-only group coverage honestly and update group validation wording. Preserve specificity and technology ranking tests from the previous task.

## Task 3 — Capability form and presentation

Files: `EmployeeCapabilityFormDialog.tsx`, a focused row selector component, management panel, history labels, capability ViewModel and relevant UI tests.

- [ ] Test saving `rows: [{ domainId: 3, maxSupportLevel: 'L1' }]`, cascade reset, multiple rows, duplicate rejection, immutable edit identity and exact optional technology submission.
- [ ] Render one initial row, Add/Remove actions, required Domain and optional Specialization/Technology; permit saving with no active specialization catalog if domain exists.
- [ ] Display missing detail as “Chưa khai báo”; search includes domain and technology. Preserve date helpers, history and refresh/error handling.
- [ ] Check layout and interactions at 375/900/1440, including long Vietnamese names and optional-field errors.

## Task 4 — Final verification

- [ ] Run scoped Jest using Node 18 + local `node_modules/jest/bin/jest.js --runTestsByPath ... --runInBand --silent` for touched ADM persistence/policies/forms and the 13 Ticket regression suites.
- [ ] Run `node_modules/typescript/bin/tsc --noEmit --pretty false`, schema dry-run tests, scoped whitespace/baseline review.
- [ ] Record actual test counts, browser boundaries and migration requirement here. Leave all code uncommitted.

## Khắc phục lỗi 400 khi schema chưa được nâng cấp

- Người dùng xác nhận lỗi tải Ma trận năng lực: SharePoint không tìm thấy `DomainId`. Nguyên nhân là reader mới select/expand cột chưa có trong snapshot schema.
- Đã sửa repository kiểm tra metadata, chỉ truy vấn/ghi lookup hiện có, giữ bản ghi Chuyên môn cũ và chặn toàn bộ batch có loại năng lực chưa lưu được trước khi ghi. Metadata được cache theo repository, xóa cache khi đọc lỗi; tải lại ứng dụng sau migration.
- Đã xác minh 15/15 kiểm thử thuộc `EmployeeCapabilitySchemaCompatibility.test.ts` và `SharePointEmployeeCapabilityRepository.test.ts`; ca hồi quy đọc trực tiếp snapshot schema người dùng cung cấp. `tsc --noEmit --pretty false` thành công.
- Chưa xác minh lại trên site chạy thật, chưa chạy migration SharePoint. Các checkbox của phần triển khai tổng thể phía trên vẫn chờ kiểm chứng tương ứng; kết quả hotfix không thay thế kiểm tra toàn bộ tính năng.
