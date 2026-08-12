# REP SLA Definition Diagnostic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ]) syntax for tracking.

**Goal:** Ghi đủ ID của TicketSLA tham chiếu SLA Definition không tìm thấy để người vận hành sửa dữ liệu SharePoint thủ công.

**Architecture:** Giữ nguyên luồng ReportDetailReadService → ReportSlaTimelineService → ActivityLogger. Chỉ thay thông báo lỗi ở nhánh đã xác minh !definition; logger hiện có sẽ xuất thông tin định danh, UI tiếp tục fail-closed với thông báo an toàn hiện tại.

**Tech Stack:** TypeScript 4.7, Jest 29, SPFx 1.20.

---

## File structure

- Modify: src/features/reporting/services/ReportDetailReadService.ts:237-238 — ném lỗi có ngữ cảnh khi SLA Definition thiếu.
- Create: test/features/reporting/services/ReportSlaTimelineDiagnostic.test.ts — kiểm thử lỗi chứa chính xác ba ID nguồn, tách khỏi test cũ hiện không biên dịch do constructor đã đổi chữ ký.
- Documentation: docs/superpowers/specs/2026-08-12-rep-sla-definition-diagnostic-design.md — design đã được duyệt; không cần sửa thêm.

### Task 1: Viết regression test cho SLA Definition thiếu

**Files:**
- Create: test/features/reporting/services/ReportSlaTimelineDiagnostic.test.ts

- [ ] **Step 1: Thêm fixture TicketSLA có lookup hợp lệ nhưng definition source rỗng**

Thêm test sau vào describe hiện có:

    it("identifies the TicketSLA when its SLA Definition cannot be loaded", async () => {
      const loadSlaTimelineSource = jest.fn().mockResolvedValue({
        ticketSla: [{
          ticketSlaId: 1001,
          ticketId: 1,
          slaDefinitionId: 501,
          startedAt: "2026-08-01T00:00:00.000Z",
        }],
        slaDefinitions: [],
        events: [],
        escalations: [],
      });
      const service = new ReportDetailReadService(
        { loadSlaTimelineSource } as never,
        { loadSourceData: jest.fn().mockResolvedValue(source) },
      );

      await expect(service.loadSlaTimeline({ query, resolvedFilter })).rejects.toThrow(
        "REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND: ticketId=1; ticketSlaId=1001; slaDefinitionId=501",
      );
    });

- [ ] **Step 2: Chạy test để xác nhận regression hiện tại**

Run:

    npx jest --config jest.config.js test/features/reporting/services/ReportSlaTimelineDiagnostic.test.ts --runInBand

Expected: test mới fail vì mã hiện tại ném REPORT_DETAIL_SOURCE_INVALID; test cũ vẫn pass.

### Task 2: Bổ sung lỗi có ngữ cảnh tối thiểu

**Files:**
- Modify: src/features/reporting/services/ReportDetailReadService.ts:237-238
- Test: test/features/reporting/services/ReportSlaTimelineDiagnostic.test.ts

- [ ] **Step 1: Thay nhánh thiếu definition bằng lỗi có ba ID**

Thay:

    if (!definition) throw new Error("REPORT_DETAIL_SOURCE_INVALID");

bằng:

    if (!definition) {
      throw new Error(
        "REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND: ticketId=" + ticketId +
          "; ticketSlaId=" + ticketSla.ticketSlaId +
          "; slaDefinitionId=" + ticketSla.slaDefinitionId,
      );
    }

Không thêm retry, không bỏ qua record, không thay đổi UI hoặc SharePoint query.

- [ ] **Step 2: Chạy regression test sau khi sửa**

Run:

    npx jest --config jest.config.js test/features/reporting/services/ReportSlaTimelineDiagnostic.test.ts --runInBand

Expected: exit code 0; test mới xác nhận lỗi nêu đủ ticketId=1, ticketSlaId=1001, slaDefinitionId=501.

- [ ] **Step 3: Kiểm thử lân cận của timeline service**

Run:

    npx jest --config jest.config.js test/features/reporting/services/ReportSlaTimelineService.test.ts --runInBand

Expected: ghi nhận kết quả độc lập; nếu test cũ đòi remap sang REPORT_SLA_TIMELINE_QUERY_FAILED nhưng service hiện rethrow lỗi nguồn, ghi rõ đó là failure có sẵn ngoài phạm vi thay đổi này, không sửa kèm.

- [ ] **Step 4: Kiểm tra diff và worktree**

Run:

    git diff --check
    git diff -- src/features/reporting/services/ReportDetailReadService.ts test/features/reporting/services/ReportSlaTimelineDiagnostic.test.ts
    git status --short

Expected: không có lỗi whitespace; chỉ source, test và tài liệu quy trình do task này tạo ra là thay đổi mới. Không stage hoặc commit.
