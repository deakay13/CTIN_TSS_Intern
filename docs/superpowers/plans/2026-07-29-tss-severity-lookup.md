# TSS Severity Lookup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đồng bộ tài liệu và source CTIN-TSS với Severity catalog và ba lookup `SeverityId` đã được BA xác nhận trên SharePoint.

**Architecture:** `TSS_Severity` cung cấp ID, code và level. Repository giữ chi tiết REST/Lookup; model nghiệp vụ giữ ID để persistence và code để UI/business rule.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Jest, SharePoint REST.

## Global Constraints

- Không sửa trực tiếp `src/config/EnvConfig.ts`; Gulp sinh file này từ `.env`.
- Không thay đổi `TicketEvents/TicketActivities`.
- Không ghi đè thay đổi có sẵn trong worktree.
- Không tự chạy `git add`, `git commit`, `git push` hoặc merge.
- Xác minh internal field name và lookup payload.

---

### Task 1: Chốt contract tài liệu và cấu hình

**Files:**
- Modify: `.docs/documents/tss-srs-v2-ai-context.md`
- Modify: `.docs/documents/tss-sla-sharepoint-lists-srs-v2.md`
- Modify: `.docs/documents/tss-tkt-sharepoint-lists-srs-v2.md`
- Modify: `.docs/documents/tss-rep-sharepoint-lists-srs-v2.md`
- Modify: `.docs/documents/tss-sharepoint-lists-srs-v2-index.md`
- Modify: `.env`
- Modify: `.env.staging`
- Modify: `test/__mocks__/envConfig.ts`

**Interfaces:**
- Produces: `TSS_SEVERITY_LIST_TITLE` / `ENV_TSS_SEVERITY_LIST_TITLE`.

- [x] Cập nhật tài liệu từ Choice `Severity` sang Lookup `SeverityId`.
- [x] Bổ sung `TSS_Severity(SeverityCode, Level)` vào catalog/index.
- [x] Thêm biến list title đồng bộ giữa production, staging và Jest mock.
- [x] Kiểm tra không còn ba data-contract field Choice cũ.

### Task 2: Thêm Severity catalog

**Files:**
- Create: `src/features/supportCatalog/models/ISeverity.ts`
- Modify: `src/features/supportCatalog/models/ISupportCatalogRepository.ts`
- Modify: `src/features/supportCatalog/config/supportCatalogSharePointSchema.ts`
- Create: `src/features/supportCatalog/repositories/SeverityRepository.ts`
- Modify: `src/features/supportCatalog/index.ts`
- Create: `test/features/supportCatalog/repositories/SeverityRepository.test.ts`

**Interfaces:**
- Produces: `ISeverity { id, code, level }`.
- Produces: `ISeverityRepository.list(): Promise<ISeverity[]>`.

- [x] Viết test repository map `Id`, `SeverityCode`, `Level`.
- [x] Chạy test và xác nhận fail vì repository chưa tồn tại.
- [x] Implement repository tối thiểu và validation.
- [x] Chạy test và xác nhận pass.

### Task 3: Chuyển Ticket sang lookup SeverityId

**Files:**
- Modify: `src/features/tickets/models/ITicket.ts`
- Modify: `src/features/tickets/config/ticketSharePointSchema.ts`
- Modify: `src/features/tickets/repositories/TicketRepository.ts`
- Modify: `test/features/tickets/repositories/TicketRepository.test.ts`

**Interfaces:**
- `ITicket.severityId?: number`
- `ITicket.severity?: TicketSeverity`

- [x] Đổi fixture test từ `Severity` Choice sang lookup `SeverityId`.
- [x] Thêm test payload update dùng lookup ID.
- [x] Chạy test và xác nhận fail đúng lý do.
- [x] Implement select/expand/map/write lookup.
- [x] Chạy test và xác nhận pass.

### Task 4: Chuyển SLA contract sang lookup SeverityId

**Files:**
- Modify: `src/features/supportSla/models/ISlaPolicy.ts`
- Modify: `src/features/supportSla/models/ISlaPolicyCatalog.ts`
- Modify: `src/features/supportSla/config/supportSlaSharePointSchema.ts`
- Modify: `src/features/supportSla/repositories/SlaPolicyRepository.ts`
- Create: `test/features/supportSla/repositories/SlaPolicyRepository.test.ts`
- Modify: các caller/test bị ảnh hưởng bởi signature lookup.

**Interfaces:**
- `ISlaPolicy.severityId: number`
- SLA lookup query sử dụng quan hệ `SeverityId`, không dùng Choice `Severity`.

- [x] Viết test query/map lookup cho SLA.
- [x] Chạy test và xác nhận fail đúng lý do.
- [x] Implement field/query/map lookup tối thiểu.
- [x] Cập nhật caller và mock để truyền `severityId`.
- [x] Chạy focused tests và xác nhận pass.

### Task 5: Verify

**Files:**
- Review: toàn bộ file thay đổi trong plan.

- [x] Tìm toàn repo để bảo đảm ba contract cũ không còn dùng `Severity` Choice.
- [x] Chạy focused Jest cho Severity, TicketRepository và SLA.
- [x] Chạy toàn bộ Jest.
- [x] Chạy TypeScript compile và `gulp bundle --ship`; full clean build bị chặn bởi tiến trình `gulp serve` đang chạy.
- [x] Review diff; GitNexus không có index cho repository `ctin-tss`.
