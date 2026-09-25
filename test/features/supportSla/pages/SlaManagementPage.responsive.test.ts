import { readFileSync } from "fs";
import { join } from "path";

describe("SlaManagementPage responsive UI checkpoints", () => {
  const stylesheet = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/styles/SlaManagementPage.module.scss",
    ),
    "utf8",
  );
  const slaFormsStyles = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/styles/SlaForms.module.scss",
    ),
    "utf8",
  );
  const eventsSection = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/sections/SlaEventsSection.tsx",
    ),
    "utf8",
  );
  const warningsSection = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/sections/SlaWarningsSection.tsx",
    ),
    "utf8",
  );
  const definitionsSection = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/sections/SlaDefinitionsSection.tsx",
    ),
    "utf8",
  );
  const notificationLogPanel = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/events/SlaNotificationLogPanel.tsx",
    ),
    "utf8",
  );
  const calendarsSection = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/sections/SlaCalendarsSection.tsx",
    ),
    "utf8",
  );
  const calendarExceptionsSection = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/sections/CalendarExceptionsSection.tsx",
    ),
    "utf8",
  );
  const notificationPreviewModal = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/events/SlaNotificationPreviewModal.tsx",
    ),
    "utf8",
  );
  const mappingsSection = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/components/sections/SlaMappingsSection.tsx",
    ),
    "utf8",
  );
  const managementPage = readFileSync(
    join(
      process.cwd(),
      "src/features/supportSla/pages/SlaManagementPage.tsx",
    ),
    "utf8",
  );

  it("uses a full-width workspace with the required checkpoints", () => {
    expect(stylesheet).toContain(".workspace");
    expect(stylesheet).toContain("width: 100%");
    expect(stylesheet).toContain("max-width: none");
    expect(stylesheet).not.toContain("max-width: 1180px");
    expect(stylesheet).not.toContain("grid-template-columns: 236px");
    expect(stylesheet).toContain("@media (max-width: 1024px)");
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (max-width: 420px)");
  });

  it("keeps the horizontal tab rail and KPI cards responsive", () => {
    expect(stylesheet).toContain(".categoryTabs");
    expect(stylesheet).toMatch(
      /\.metricStrip\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 1024px\)[\s\S]*?\.metricStrip,[\s\S]*?repeat\(2,/,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 420px\)[\s\S]*?\.metricStrip,[\s\S]*?1fr/,
    );
    expect(stylesheet).toContain("border: 1px solid #e2e8f0");
    expect(stylesheet).toContain("border-top: 3px solid #0078d4");
    expect(stylesheet).toContain("font-size: 28px");
    expect(stylesheet).not.toMatch(/\.metricStrip\s*\{[^}]*?display:\s*none/);
    expect(managementPage).toMatch(/<SlaMetricStrip\s+metrics=\{metrics\}\s*\/>[\s\S]*?<div\s+className=\{styles\.shell\}/);
  });

  it("keeps controls touch-friendly and keyboard focus visible", () => {
    expect(stylesheet).toContain("min-height: 44px");
    expect(stylesheet).toContain(":focus-visible");
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("keeps SLA forms responsive at mobile, tablet, and desktop widths", () => {
    expect(slaFormsStyles).toContain("@media (max-width: 768px)");
    expect(slaFormsStyles).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(slaFormsStyles).toContain("@media (min-width: 1025px)");
  });

  it("keeps the catalog page-size selector inside its pagination surface", () => {
    expect(stylesheet).toMatch(
      /\.catalogPagination\s*\{[\s\S]*?position:\s*relative;/,
    );
    expect(stylesheet).toMatch(
      /\.catalogPagination > div:last-child\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?right:\s*16px;/,
    );
  });

  it("lets the page keep scrolling when the pointer is over SLA catalog rows", () => {
    [definitionsSection, mappingsSection, calendarsSection, calendarExceptionsSection, warningsSection]
      .forEach((section) => expect(section).toContain('scrollMode="page"'));
  });

  it("places notification evaluation and its log page with SLA events", () => {
    expect(eventsSection).toContain('id: "sla-events:evaluate-notifications"');
    expect(eventsSection).toContain('id: "sla-events:notification-log"');
    expect(eventsSection).toContain('label="Quét và gửi cảnh báo"');
    expect(eventsSection).toContain("onBack={() => onNotificationLogChange(false)}");
    expect(eventsSection).toContain("onNotificationLogChange(true)");
    expect(eventsSection).toContain("vm.previewNotifications()");
    expect(eventsSection).toContain("<SlaNotificationPreviewModal");
    expect(eventsSection).not.toContain('title="Quét và gửi cảnh báo SLA?"');
    expect(notificationPreviewModal).toContain("Ticket đang cảnh báo");
    expect(notificationPreviewModal).toContain("Người đang đảm nhận");
    expect(notificationPreviewModal).toContain("Người sẽ nhận");
    expect(notificationPreviewModal).toContain("useIsMobile(1024)");
    expect(notificationPreviewModal).toContain('size={isCompactViewport ? "fullscreen" : "xlarge"}');
    expect(notificationPreviewModal).toContain("SlaMobileCardList");
    expect(notificationPreviewModal).toContain("DataTable");
    expect(notificationPreviewModal).toContain('scrollMode="page"');
    expect(warningsSection).not.toContain("Quét và gửi cảnh báo");
    expect(warningsSection).not.toContain("Nhật ký cảnh báo");
    expect(warningsSection).not.toContain("notificationLogs");
    expect(warningsSection).toContain('label: "Import Excel"');
    expect(warningsSection).toContain('iconName: "ExcelDocument"');
    expect(warningsSection).not.toContain('label: "Nhập Excel"');
    expect(definitionsSection).toContain('label: "Import Excel"');
    expect(definitionsSection).toContain('iconName: "ExcelDocument"');
    expect(definitionsSection).not.toContain('label: "Nhập Excel"');
    expect(notificationLogPanel).toContain('aria-label="Nhật ký cảnh báo SLA"');
    expect(notificationLogPanel).toContain('label="Quay lại Sự kiện SLA"');
    expect(notificationLogPanel).toContain("hideInfo");
    expect(notificationLogPanel).not.toContain("SlaMetricStrip");
    expect(notificationLogPanel).toContain("onClick={onBack}");
    expect(notificationLogPanel).toContain("{!isMobile && (");
    expect(notificationLogPanel).toContain("vm.replayNotification(command.key)");
    expect(eventsSection).not.toContain('id: "sla-events:controls"');
  });

  it("keeps the SLA event toolbar from shrinking action labels at desktop width", () => {
    expect(eventsSection).toContain("styles.eventToolbar");
    expect(stylesheet).toContain(".eventToolbar");
    expect(stylesheet).toMatch(/\.eventToolbar\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
    expect(stylesheet).toMatch(/\.eventToolbar \.catalogActions > button\s*\{[\s\S]*?white-space:\s*nowrap;/);
  });

  it("keeps the shared exception catalog available at desktop, tablet and mobile checkpoints", () => {
    expect(calendarsSection).toContain('useIsMobile(1024)');
    expect(calendarsSection).toContain('useIsMobile(768)');
    expect(calendarsSection).toContain('label="Danh sách ngày nghỉ"');
    expect(calendarsSection).toContain('!isMobile && (');
    expect(calendarsSection).toMatch(
      /<ActionButton\s+iconName="Calendar"\s+label="Danh sách ngày nghỉ"\s+onClick=\{openExceptionCatalog\}\s+variant="full"\s*\/>/,
    );
    expect(calendarsSection).toContain('exceptions={vm.calendarExceptions}');
    expect(calendarExceptionsSection).toContain('useIsMobile(1024)');
    expect(calendarExceptionsSection).toContain('useIsMobile(768)');
    expect(calendarExceptionsSection).toContain("!isCompactViewport");
    expect(calendarExceptionsSection).toContain("isCompactViewport");
    expect(calendarExceptionsSection).toContain("SlaMobileCardList");
    expect(calendarExceptionsSection).toContain('id: "sla-calendar-exceptions:back"');
    expect(calendarExceptionsSection).toContain('label: "Quay lại lịch chính sách"');
    expect(calendarExceptionsSection).toContain('label="Quay lại lịch chính sách"');
    expect(calendarExceptionsSection).toContain('intent: "primary"');
    expect(calendarExceptionsSection).toContain('!isMobile && (');
    expect(managementPage).not.toContain('label="Quay lại lịch chính sách"');
  });

  it("keeps project-link synchronization accessible at desktop, tablet and mobile checkpoints", () => {
    expect(mappingsSection).toContain("useIsMobile(1024)");
    expect(mappingsSection).toContain("useIsMobile(768)");
    expect(mappingsSection).toContain('id: "sla-mappings:synchronize"');
    expect(mappingsSection).toContain('label="Đồng bộ liên kết dự án"');
    expect(mappingsSection).toMatch(
      /id: "sla-mappings:synchronize"[\s\S]*?intent: "primary"[\s\S]*?id: "sla-mappings:create"/,
    );
    expect(mappingsSection).toMatch(
      /iconName="Sync"[\s\S]*?variant="full"[\s\S]*?iconName="Add"/,
    );
    expect(mappingsSection).toContain("loading={vm.isSynchronizingMappings}");
    expect(mappingsSection).toContain('title="Đồng bộ liên kết dự án?"');
    expect(mappingsSection).toContain("<ConfirmDialog");
  });

  it("aligns toolbar layout and styling across all 6 SLA catalog sections", () => {
    expect(stylesheet).toMatch(/\.sectionToolbar\s*\{[\s\S]*?border-radius:\s*12px;/);
    expect(stylesheet).toMatch(/\.sectionToolbar\s*\{[\s\S]*?background:\s*#f8fafc;/);
    expect(stylesheet).toMatch(/\.sectionToolbar\s*\{[\s\S]*?border:\s*1px solid #dbe7f3;/);
    expect(stylesheet).toMatch(/\.filterSelect\s*\{[\s\S]*?border-radius:\s*8px;/);
    expect(stylesheet).toMatch(/\.filterSelect\s*\{[\s\S]*?height:\s*40px;/);

    [
      definitionsSection,
      mappingsSection,
      calendarsSection,
      calendarExceptionsSection,
      warningsSection,
      eventsSection,
    ].forEach((section) => {
      expect(section).toContain("<SearchBox");
      expect(section).toContain("styles.toolbarSearchField");
      expect(section).toContain("styles.toolbarControlsGroup");
    });
  });
});
