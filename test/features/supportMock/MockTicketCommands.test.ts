import type { ISlaPolicy } from "@features/supportCatalog";
import type { IBusinessCalendar } from "@features/supportSla";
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
  isActive: true,
};

const policy: ISlaPolicy = {
  id: 503,
  code: "SLA-S-MEDIUM-V1",
  supportProjectId: 103,
  severity: "Medium",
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

describe("MockTicketCommands", () => {
  it("triages and projects BusinessHours SLA policies from JSON calendar data", async () => {
    const tickets = new MockTicketDataSource(new Map<string, string>(), { tickets: [ticket], events: [] });
    const commands = new MockTicketCommands(
      tickets,
      new MockSlaPolicyCatalog(new Map<string, string>(), [policy]),
      new MockSlaCalendarProvider([businessCalendar]),
    );

    await commands.triage({
      ticketId: ticket.id,
      actor: createMockSupportAccess({ email: "manager@ctin.vn", displayName: "Manager" }),
      supportProjectId: policy.supportProjectId,
      severity: policy.severity,
    });

    await expect(tickets.getById(ticket.id)).resolves.toMatchObject({
      status: "Triaged",
      slaPolicyId: policy.id,
      sla: { calendarType: "BusinessHours" },
    });
  });
});
