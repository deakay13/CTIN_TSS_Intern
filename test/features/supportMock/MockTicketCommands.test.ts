import type { ISupportCatalogManagement } from "@features/supportCatalog";
import type { IBusinessCalendar, ISlaPolicy } from "@features/supportSla";
import type { ITicketQueueItem } from "@features/tickets/viewmodels/useTicketListVM";

import MockSlaCalendarProvider from "@features/supportMock/MockSlaCalendarProvider";
import MockSlaPolicyCatalog from "@features/supportMock/MockSlaPolicyCatalog";
import MockTicketCommands from "@features/supportMock/MockTicketCommands";
import MockTicketDataSource from "@features/supportMock/MockTicketDataSource";
import { createMockSupportAccess } from "@features/supportMock/MockSupportData";

const businessCalendar: IBusinessCalendar = {
  id: 1,
  code: "VN-OFFICE",
  name: "Giờ hành chính",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [
    { weekday: "Monday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Tuesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Wednesday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Thursday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
    { weekday: "Friday", startMinuteOfDay: 480, endMinuteOfDay: 1020 },
  ],
  holidays: [],
  status: "Published",
  isActive: true,
};

const policy: ISlaPolicy = {
  id: 503,
  code: "SLA-S-MEDIUM-V1",
  supportProjectId: 103,
  severityId: 4,
  severity: "Medium",
  severityLevel: "4",
  calendarType: "BusinessHours",
  businessCalendarId: businessCalendar.id,
  responseMinutes: 120,
  resolutionMinutes: 1440,
  warningPercent: 60,
  riskPercent: 80,
  version: 1,
  isActive: true,
};

const ticket: ITicketQueueItem = {
  id: 1,
  ticketNumber: "TSS-20260722-0001",
  source: "Portal",
  status: "New",
  region: "South",
  summary: "Không truy cập được dịch vụ",
  requesterEmail: "requester@ctin.vn",
  slaState: "OnTrack" as const,
  slaElapsedPercent: 0,
};

const createCatalog = (): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([{
    id: policy.supportProjectId,
    code: "HTKT-S-01",
    customerName: "South customer",
    owningRegion: "South",
    customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
    customerServiceEndAt: new Date("2027-01-01T00:00:00.000Z"),
    isActive: true,
  }]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([{
    id: 701,
    assetCode: "AST-701",
    serialNumber: "SN-701",
    supportProjectId: policy.supportProjectId,
    status: "Operating",
  }]),
  saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue([{ id: 801, code: "NETWORK", name: "Network", isActive: true }]),
  saveCategory: jest.fn(),
});

describe("MockTicketCommands", () => {
  it("triages and projects BusinessHours SLA policies from JSON calendar data", async () => {
    const tickets = new MockTicketDataSource(new Map<string, string>(), { tickets: [ticket], events: [] });
    const commands = new MockTicketCommands(
      tickets,
      new MockSlaPolicyCatalog(new Map<string, string>(), [policy]),
      new MockSlaCalendarProvider([businessCalendar]),
      createCatalog(),
    );

    await commands.triage({
      ticketId: ticket.id,
      actor: createMockSupportAccess({ email: "manager@ctin.vn", displayName: "Manager" }),
      supportProjectId: policy.supportProjectId,
      severityId: 4,
      severity: policy.severity,
      categoryId: 801,
      assetId: 701,
    });

    await expect(tickets.getById(ticket.id)).resolves.toMatchObject({
      status: "Triaged",
      slaPolicyId: policy.id,
      categoryId: 801,
      assetId: 701,
      sla: { calendarType: "BusinessHours" },
    });
  });

  it("rejects triage when the selected asset does not belong to the support project", async () => {
    const tickets = new MockTicketDataSource(new Map<string, string>(), { tickets: [ticket], events: [] });
    const catalog = createCatalog();
    catalog.listProjects.mockResolvedValue([
      {
        id: policy.supportProjectId,
        code: "HTKT-S-01",
        customerName: "South customer",
        owningRegion: "South",
        customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
        customerServiceEndAt: new Date("2027-01-01T00:00:00.000Z"),
        isActive: true,
      },
      {
        id: 104,
        code: "HTKT-S-02",
        customerName: "Other customer",
        owningRegion: "South",
        customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
        customerServiceEndAt: new Date("2027-01-01T00:00:00.000Z"),
        isActive: true,
      },
    ]);
    const commands = new MockTicketCommands(
      tickets,
      new MockSlaPolicyCatalog(new Map<string, string>(), [policy]),
      new MockSlaCalendarProvider([businessCalendar]),
      catalog,
    );

    await expect(commands.triage({
      ticketId: ticket.id,
      actor: createMockSupportAccess({ email: "manager@ctin.vn", displayName: "Manager" }),
      supportProjectId: 104,
      severityId: 4,
      severity: policy.severity,
      categoryId: 801,
      assetId: 701,
    })).rejects.toThrow("Selected asset does not belong to the support project.");
  });
});
