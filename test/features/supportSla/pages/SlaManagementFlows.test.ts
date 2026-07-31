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

  it("implements the BA flow identifiers and review steps", () => {
    expect(definitionFlow).toContain('flowId="SLA-FL-01"');
    expect(mappingFlow).toContain('flowId="SLA-FL-02"');
    expect(calendarFlow).toContain('flowId="SLA-CALENDAR"');
    expect(warningFlow).toContain('flowId="SLA-FL-05"');
    expect(controlPanel).toContain('flowId="SLA-RECALC"');
    expect(definitionFlow).toContain("Publish version");
    expect(mappingFlow).toContain("Resolver chọn priority nhỏ nhất");
    expect(warningFlow).toContain("idempotency key");
    expect(definitionFlow).toContain("SlaCodeVersion");
    expect(definitionFlow).toContain("`${normalizedCode}-${nextVersion}`");
  });

  it("does not perform the former hard-coded catalog writes from the page", () => {
    expect(page).not.toContain("projectId: 1");
    expect(page).not.toContain('code: "VN-CUSTOM"');
    expect(page).not.toContain("Date.now()");
  });

  it("composes the UI from core templates instead of raw page controls", () => {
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

  it("preserves ids for edit operations instead of forcing create", () => {
    expect(viewModel).toContain("dataSource.saveWarning(warning)");
    expect(viewModel).toContain("dataSource.saveMapping(mapping)");
    expect(viewModel).not.toContain("saveWarning({ ...warning, id: 0 })");
    expect(viewModel).not.toContain("saveMapping({ ...mapping, id: 0 })");
  });

  it("keeps the sidebar white and all flow dialogs responsive and accessible", () => {
    expect(pageStyles).toMatch(/\.menu\s*\{[\s\S]*?background:\s*#fff;/);
    expect(flowShell).toContain("SidePanel");
    expect(flowStyles).toContain("min-height: 44px");
    expect(flowStyles).toContain("@media (max-width: 768px)");
    expect(flowStyles).toContain("@media (prefers-reduced-motion: reduce)");
    expect(events).toContain("Modal");
  });
});
