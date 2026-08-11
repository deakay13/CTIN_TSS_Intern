import { readFileSync } from "fs";
import { join } from "path";

const read = (relativePath: string): string =>
  readFileSync(join(process.cwd(), relativePath), "utf8");

describe("SLA BA flow UI acceptance", () => {
  const page = read("src/features/supportSla/pages/SlaManagementPage.tsx");
  const navigation = read("src/features/supportSla/components/layout/SlaSectionNavigation.tsx");
  const definitionFlow = read("src/features/supportSla/components/forms/SlaDefinitionFlow.tsx");
  const durationField = read("src/features/supportSla/components/forms/SlaDurationField.tsx");
  const mappingFlow = read("src/features/supportSla/components/forms/SlaMappingFlow.tsx");
  const calendarFlow = read("src/features/supportSla/components/forms/BusinessCalendarFlow.tsx");
  const warningFlow = read("src/features/supportSla/components/forms/SlaWarningFlow.tsx");
  const flowShell = read("src/features/supportSla/components/flow/SlaFlowShell.tsx");
  const definitions = read("src/features/supportSla/components/sections/SlaDefinitionsSection.tsx");
  const mappings = read("src/features/supportSla/components/sections/SlaMappingsSection.tsx");
  const calendars = read("src/features/supportSla/components/sections/SlaCalendarsSection.tsx");
  const warnings = read("src/features/supportSla/components/sections/SlaWarningsSection.tsx");
  const events = read("src/features/supportSla/components/sections/SlaEventsSection.tsx");
  const controlPanel = read("src/features/supportSla/components/events/SlaControlPanel.tsx");
  const viewModel = read("src/features/supportSla/viewmodels/useSlaAdministrationVM.ts");
  const pageStyles = read("src/features/supportSla/pages/SlaManagementPage.module.scss");
  const flowStyles = read("src/features/supportSla/components/flow/SlaFlowShell.module.scss");

  it("keeps the five BA catalog sections and opens dedicated forms", () => {
    ["Chính sách SLA", "Liên kết dự án", "Lịch tính SLA", "Chính sách cảnh báo", "Sự kiện SLA"]
      .forEach((label) => expect(navigation).toContain(label));
    [
      "SlaDefinitionsSection",
      "SlaMappingsSection",
      "SlaCalendarsSection",
      "SlaWarningsSection",
      "SlaEventsSection",
    ].forEach((component) => expect(page).toContain(component));
    expect(definitions).toContain("SlaDefinitionFlow");
    expect(mappings).toContain("SlaMappingFlow");
    expect(calendars).toContain("BusinessCalendarFlow");
    expect(warnings).toContain("SlaWarningFlow");
  });

  it("uses the horizontal core TabBar without the former SLA sidebar", () => {
    expect(navigation).toContain('from "@core/ui/tabs"');
    expect(navigation).toContain("<TabBar");
    expect(navigation).not.toContain("<aside");
    expect(navigation).not.toContain("styles.menu");
    expect(page).not.toContain("PageLayout");
    expect(page).not.toContain("TSS <b>/</b> Admin");
    expect(page).not.toContain('title="Chính sách SLA"');
  });

  it("keeps catalog sections focused on their data tables", () => {
    [definitions, mappings, calendars, warnings].forEach((section) =>
      expect(section).toContain("DataTable"));
  });

  it("paginates the project mapping and warning policy lists", () => {
    [mappings, warnings].forEach((section) => {
      expect(section).toContain('from "@core/ui/pagination"');
      expect(section).toContain("usePagination(");
      expect(section).toContain("<PaginationControls");
      expect(section).toContain("pageSizeOptions={[10, 20, 50]}");
    });
    expect(mappings).toContain("? policy.code");
    expect(mappings).not.toContain("`${policy.code} · ${policy.version}`");
    expect(mappings).toMatch(/usePagination\(filteredMappings,\s*10,\s*\[\s*searchText,\s*selectedSeverity,\s*\]\)/);
    expect(warnings).toMatch(/usePagination\(filteredWarnings,\s*10,\s*\[\s*searchText,\s*selectedStatus,\s*\]\)/);
    expect(mappings).toContain("items={mappingPagination.paginatedItems}");
    expect(warnings).toContain("items={warningPagination.paginatedItems}");
    expect(mappings).toContain("totalItems={filteredMappings.length}");
    expect(warnings).toContain("totalItems={filteredWarnings.length}");
    expect(mappings).toContain("onPageChange={mappingPagination.setCurrentPage}");
    expect(warnings).toContain("onPageChange={warningPagination.setCurrentPage}");
    expect(mappings).toContain("onPageSizeChange={mappingPagination.setPageSize}");
    expect(warnings).toContain("onPageSizeChange={warningPagination.setPageSize}");
  });

  it("uses one dropdown selector for the three SLA Events subpages", () => {
    expect(events).toContain("SlaEventPage");
    expect(events).toContain("SLA_EVENT_PAGE_META");
    expect(events).toContain("activePage");
    expect(events).not.toContain("eventAccordion");
    expect(pageStyles).toContain(".eventPageSelector");
  });

  it("renders only the selected SLA Events subpage", () => {
    const controls = events.indexOf('activePage === "controls"');
    const history = events.indexOf('activePage === "history"');
    expect(controls).toBeGreaterThan(-1);
    expect(history).toBeGreaterThan(controls);
    expect(events).toContain("<SlaControlPanel");
    expect(events).toContain("styles.filterPanel");
    expect(events).toContain("styles.timeline");
  });

  it("groups SLA controls into focused forms and keeps recalculation with monitor actions", () => {
    [
      "Quyền, quy trình và chính sách SLA",
      "Các mốc thời gian SLA",
      "Yêu cầu tạm dừng SLA",
      "Xử lý yêu cầu tạm dừng",
    ].forEach((label) => expect(controlPanel).toContain(label));
    expect(controlPanel).toContain('const SLA_TIME_TARGETS = ["response", "onsite", "workaround", "resolution"]');
    expect(controlPanel).toContain("Không áp dụng trong chính sách hiện tại.");
    expect(events).toContain('label="Tính lại SLA"');
    expect(controlPanel).not.toContain('label="Tính lại SLA"');
  });

  it("keeps the SLA event search aligned with filters at all layout checkpoints", () => {
    expect(events).toContain("className={styles.eventSearch}");
    expect(pageStyles).toContain(".eventSearch input");
    expect(pageStyles).toContain("height: 34px");
    expect(pageStyles).toContain("min-height: 44px");
    expect(pageStyles).toContain("@media (max-width: 1024px)");
    expect(pageStyles).toContain("@media (max-width: 768px)");
  });

  it("implements the BA flow identifiers and review steps", () => {
    expect(definitionFlow).toContain("Publish");
    expect(definitionFlow).toContain("normalizedCode");
  });

  it("enters SLA targets as hours and minutes and shows every target in minutes", () => {
    expect(definitionFlow).toContain("SlaDurationField");
    ["Phản hồi đầu tiên", "Có mặt tại hiện trường", "Khắc phục tạm thời", "Xử lý hoàn tất", "Chu kỳ cập nhật"]
      .forEach((label) => expect(definitionFlow).toContain(`label=\"${label}\"`));
    expect(durationField).toContain('label="Giờ"');
    expect(durationField).toContain('label="Phút"');
    expect(durationField).toContain("hoursValue * 60 + minutesValue");
    expect(durationField).toContain("Phút phải là số nguyên từ 0 đến 59.");
    ["responseMinutes", "onsiteMinutes", "workaroundMinutes", "resolutionMinutes", "updateMinutes"]
      .forEach((field) => expect(definitions).toContain(`policy.${field}`));
    expect(definitions).toContain("`${value} phút`");
    expect(definitions).not.toContain("`${policy.responseMinutes}m`");
  });

  it("shows DateTime effectiveness and SharePoint revision history", () => {
    expect(definitionFlow).toContain('type="datetime-local"');
    expect(definitionFlow).toContain("Bắt đầu hiệu lực (giờ địa phương:");
    expect(definitionFlow).toContain("Kết thúc hiệu lực (giờ địa phương:");
    expect(definitions).toContain('title: "Ngày bắt đầu"');
    expect(definitions).toContain('title: "Ngày kết thúc"');
    expect(definitions).not.toContain('title: "Hiệu lực SLA"');
    expect(definitions).not.toContain("DISPLAY_TIME_ZONE");
    expect(definitions).toContain("formatSlaInstant(policy.effectiveFrom)");
    expect(definitions).toContain("formatSlaInstant(policy.effectiveTo)");
    expect(definitions).toContain('title: "Phiên bản"');
    expect(definitions).toContain("Xem lịch sử phiên bản");
    expect(definitions).toContain("AuditHistoryPanel");
  });

  it("does not perform hard-coded catalog writes from the page", () => {
    expect(page).not.toContain("projectId: 1");
    expect(page).not.toContain('code: "VN-CUSTOM"');
    expect(page).not.toContain("Date.now()");
  });

  it("composes the UI from existing templates", () => {
    [definitions, mappings, calendars, warnings].forEach((section) =>
      expect(section).toContain("DataTable"));
    [definitionFlow, mappingFlow, calendarFlow, warningFlow].forEach((form) => {
      expect(form).toContain("SlaFlowShell");
      expect(form).not.toContain("<select");
    });
    expect(flowShell).toContain("SidePanel");
    expect(flowShell).toContain("ConfirmDialog");
    expect(page).not.toContain("<table");
    expect(page).not.toContain("window.confirm");
  });

  it("uses Vietnamese business labels while preserving technical enum values", () => {
    expect(definitionFlow).toContain('label="Mức độ nghiêm trọng"');
    expect(definitionFlow).toContain('label="Lịch tính SLA"');
    expect(mappingFlow).toContain("Liên kết dự án và mức độ nghiêm trọng");
    expect(calendarFlow).toContain("Tạo lịch tính SLA");
    expect(warningFlow).toContain("Tạo chính sách cảnh báo");
    expect(events).toContain("Sự kiện SLA");
    expect(definitionFlow).toContain('status: "Draft"');
    expect(definitionFlow).toContain('calendar.status === "Published"');
  });

  it("uses one page for every SLA catalog create and update form", () => {
    [definitionFlow, mappingFlow, calendarFlow, warningFlow].forEach((form) => {
      expect(form).toContain("singlePage");
      expect(form).toContain("currentStep={0}");
      expect(form).toContain("steps={[]}");
      expect(form).toContain("formSections");
      expect(form).not.toContain("SlaReviewGrid");
      expect(form).not.toContain("setStep");
    });
    expect(flowShell).toContain("singlePage?: boolean");
  });

  it("preserves ids for edit operations and responsive flow dialogs", () => {
    expect(viewModel).toContain("dataSource.saveWarning(warning)");
    expect(viewModel).toContain("dataSource.saveMapping(mapping)");
    expect(viewModel).not.toContain("saveWarning({ ...warning, id: 0 })");
    expect(viewModel).not.toContain("saveMapping({ ...mapping, id: 0 })");
    expect(flowStyles).toContain("min-height: 44px");
    expect(flowStyles).toContain("@media (max-width: 768px)");
    expect(flowStyles).toContain("@media (prefers-reduced-motion: reduce)");
    expect(events).toContain("Modal");
  });
});
