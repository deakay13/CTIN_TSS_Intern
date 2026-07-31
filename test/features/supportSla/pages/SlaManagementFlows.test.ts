import { readFileSync } from "fs";
import { join } from "path";

const read = (relativePath: string): string =>
  readFileSync(join(process.cwd(), relativePath), "utf8");

describe("SLA BA flow UI acceptance", () => {
  const page = read("src/features/supportSla/pages/SlaManagementPage.tsx");
  const navigation = read("src/features/supportSla/components/layout/SlaSectionNavigation.tsx");
  const definitionFlow = read("src/features/supportSla/components/forms/SlaDefinitionFlow.tsx");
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
    ["SLA Definitions", "Project Mapping", "Business Calendar", "Warning Policy", "SLA Events"]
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

  it("applies the shared KPI strip to all five sections", () => {
    [definitions, mappings, calendars, warnings, events].forEach((section) =>
      expect(section).toContain("SlaMetricStrip"));
    expect(pageStyles).toContain(".metricStrip");
  });

  it("uses one dropdown selector for the three SLA Events subpages", () => {
    expect(events).toContain("SlaEventPage");
    expect(events).toContain("SLA_EVENT_PAGE_OPTIONS");
    expect(events).toContain("SLA_EVENT_PAGE_META");
    expect(events).toContain("activePage");
    expect(events).toContain("DropdownField");
    expect(events).toContain("Danh m\\u1ee5c SLA Events");
    expect(events).not.toContain("eventAccordion");
    expect(pageStyles).toContain(".eventPageSelector");
  });

  it("renders only the selected SLA Events subpage", () => {
    const overview = events.indexOf('activePage === "overview"');
    const controls = events.indexOf('activePage === "controls"');
    const history = events.indexOf('activePage === "history"');
    expect(overview).toBeGreaterThan(-1);
    expect(overview).toBeLessThan(controls);
    expect(controls).toBeLessThan(history);
    expect(events).toContain("<SlaControlPanel");
    expect(events).toContain("styles.filterPanel");
    expect(events).toContain("styles.timeline");
  });

  it("implements the BA flow identifiers and review steps", () => {
    expect(definitionFlow).toContain('flowId="SLA-FL-01"');
    expect(mappingFlow).toContain('flowId="SLA-FL-02"');
    expect(calendarFlow).toContain('flowId="SLA-CALENDAR"');
    expect(warningFlow).toContain('flowId="SLA-FL-05"');
    expect(controlPanel).toContain('flowId="SLA-RECALC"');
    expect(definitionFlow).toContain("Publish version");
    expect(definitionFlow).toContain("SlaCodeVersion");
    expect(definitionFlow).toContain("`${normalizedCode}-${nextVersion}`");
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
