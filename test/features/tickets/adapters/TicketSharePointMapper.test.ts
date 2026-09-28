import {
  mapSharePointTicket,
  mapSharePointTickets,
  STANDARD_TICKET_SELECT_FIELDS,
  TICKET_EXPAND_FIELDS,
} from "../../../../src/features/tickets/adapters/sharepointAdapter/TicketSharePointMapper";
import {
  serializeTicketCreate,
  serializeTicketUpdate,
} from "../../../../src/features/tickets/adapters/sharepointAdapter/TicketSharePointSerializer";

describe("mapSharePointTicket", () => {
  it("dual-writes the canonical channel lookup and legacy snapshot", () => {
    const payload = serializeTicketCreate({
      id: 0,
      ticketCode: "TSS-2026-CHANNEL-01",
      subject: "Channel identity",
      description: "Verify channel lookup and snapshot.",
      source: "Phone",
      channelId: 7,
      status: "New",
      requesterEmail: "requester@ctin.vn",
      createdAt: new Date("2026-09-15T08:00:00.000Z"),
    });

    expect(payload).toMatchObject({ Channel: "Phone", ChannelIdId: 7 });
  });

  it("prefers the channel lookup code while retaining legacy-only read compatibility", () => {
    const canonical = mapSharePointTicket({
      Id: 92,
      TicketCode: "TSS-2026-0092",
      Subject: "Canonical channel",
      Status: "New",
      Channel: "Manual",
      ChannelIdId: 7,
      ChannelId: { Id: 7, Title: "Điện thoại", ChannelCode: "Phone" },
      ApprovalStatus: "NotRequired",
      Created: "2026-09-15T08:00:00.000Z",
    });
    const legacy = mapSharePointTicket({
      Id: 93,
      TicketCode: "TSS-2026-0093",
      Subject: "Legacy channel",
      Status: "New",
      Channel: "Manual",
      ApprovalStatus: "NotRequired",
      Created: "2026-09-15T08:00:00.000Z",
    });

    expect(canonical).toMatchObject({ channelId: 7, source: "Phone" });
    expect(legacy).toMatchObject({ source: "Manual" });
    expect(TICKET_EXPAND_FIELDS).toContain("ChannelId");
    expect(STANDARD_TICKET_SELECT_FIELDS).toEqual(expect.arrayContaining([
      "ChannelIdId", "ChannelId/Id", "ChannelId/ChannelCode",
    ]));
  });

  it("writes CustomerId as a lookup id and CustomerCode only as its creation snapshot", () => {
    const payload = serializeTicketCreate({
      id: 0,
      ticketCode: "TSS-2026-0001",
      subject: "Customer identity contract",
      description: "Verify lookup and snapshot fields stay distinct.",
      source: "Manual",
      status: "New",
      requesterEmail: "requester@ctin.vn",
      customerId: 52,
      projectId: 101,
      customerSnapshot: { id: 52, code: "CTIN-HN", name: "CTIN Hà Nội" },
      projectSnapshot: { id: 101, code: "DA-2026-001" },
      createdAt: new Date("2026-08-12T08:00:00.000Z"),
    });

    expect(payload).toMatchObject({
      CustomerIdId: 52,
      CustomerCode: "CTIN-HN",
      ProjectIdId: 101,
      ProjectCode: "DA-2026-001",
    });
    expect(payload.CustomerId).toBeUndefined();
    expect(payload.CustomerIdId).not.toBe(payload.CustomerCode);
  });

  it("reads CustomerId independently from the CustomerCode snapshot", () => {
    const ticket = mapSharePointTicket({
      Id: 91,
      TicketCode: "TSS-2026-0091",
      Subject: "Customer identity mapping",
      Status: "New",
      Channel: "Manual",
      CustomerIdId: 52,
      CustomerCode: "CTIN-HN",
      ProjectIdId: 101,
      ProjectCode: "DA-2026-001",
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
    });

    expect(ticket.customerId).toBe(52);
    expect(ticket.customerSnapshot).toMatchObject({ id: 52, code: "CTIN-HN" });
  });

  it("fills the device name from the expanded Device lookup when a legacy snapshot has no name", () => {
    const ticket = mapSharePointTicket({
      Id: 94,
      TicketCode: "TSS-2026-0094",
      Subject: "Legacy device snapshot",
      Status: "New",
      Channel: "Manual",
      DeviceIdId: 901,
      DeviceCode: "DEV-901",
      DeviceId: { Id: 901, DeviceCode: "DEV-901", DeviceName: "Core Router" },
      DeviceSnapshotJson: JSON.stringify({ id: 901, code: "DEV-901", serialNumber: "SN-901" }),
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
    });

    expect(ticket.deviceSnapshot).toEqual({
      id: 901,
      code: "DEV-901",
      name: "Core Router",
      serialNumber: "SN-901",
    });
    expect(STANDARD_TICKET_SELECT_FIELDS).toContain("DeviceId/DeviceName");
  });

  it("preserves a persisted device name while filling only missing snapshot fields", () => {
    const ticket = mapSharePointTicket({
      Id: 95,
      TicketCode: "TSS-2026-0095",
      Subject: "Persisted device snapshot",
      Status: "New",
      Channel: "Manual",
      DeviceIdId: 902,
      DeviceCode: "DEV-902",
      DeviceId: { Id: 902, DeviceCode: "DEV-902", DeviceName: "Current Router Name" },
      DeviceSnapshotJson: JSON.stringify({ id: 902, code: "DEV-902", name: "Historical Router Name" }),
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
    });

    expect(ticket.deviceSnapshot).toMatchObject({
      id: 902,
      code: "DEV-902",
      name: "Historical Router Name",
    });
  });

  it("persists an OutOfScope Ticket without fabricated scope lookups", () => {
    const payload = serializeTicketCreate({
      id: 0,
      ticketCode: "TSS-2026-OUT-01",
      subject: "Unknown serial",
      description: "Serial is outside the catalogue.",
      source: "Manual",
      status: "New",
      requesterEmail: "requester@ctin.vn",
      serialNumber: "UNKNOWN-SN",
      scopeResolutionState: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
      severityId: 15,
      slaSnapshot: { policyCode: "Out of scope", state: "OnTrack" },
      createdAt: new Date("2026-08-12T08:00:00.000Z"),
    });

    expect(payload).toMatchObject({
      Title: "Unknown serial",
      SerialNumber: "UNKNOWN-SN",
      ScopeResolutionState: "OutOfScope",
      SeverityIdId: 15,
      SlaSnapshotJson: JSON.stringify({ policyCode: "Out of scope", state: "OnTrack" }),
    });
    expect(payload).not.toHaveProperty("CustomerIdId");
    expect(payload).not.toHaveProperty("ProjectIdId");
    expect(payload).not.toHaveProperty("DeviceIdId");
    expect(payload).not.toHaveProperty("CustomerCode");
    expect(payload).not.toHaveProperty("ProjectCode");
  });

  it("persists an optional OutOfScope Customer lookup and immutable snapshot without Project or Device", () => {
    const payload = serializeTicketCreate({
      id: 0,
      ticketCode: "TSS-2026-OUT-CUSTOMER-01",
      subject: "Unknown serial with customer",
      description: "Serial is outside the catalogue.",
      source: "Manual",
      status: "New",
      requesterEmail: "requester@ctin.vn",
      customerId: 52,
      customerSnapshot: { id: 52, code: "CTIN-HN", name: "CTIN Hà Nội" },
      serialNumber: "UNKNOWN-SN-CUSTOMER",
      scopeResolutionState: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
      severityId: 15,
      createdAt: new Date("2026-08-12T08:00:00.000Z"),
    });

    expect(payload).toMatchObject({
      CustomerIdId: 52,
      CustomerCode: "CTIN-HN",
      CustomerSnapshotJson: JSON.stringify({ id: 52, code: "CTIN-HN", name: "CTIN Hà Nội" }),
      ScopeResolutionState: "OutOfScope",
    });
    expect(payload).not.toHaveProperty("ProjectIdId");
    expect(payload).not.toHaveProperty("DeviceIdId");
  });

  it("writes canonical code snapshots when scope is supplemented later", () => {
    expect(serializeTicketUpdate({
      customerId: 52,
      projectId: 101,
      deviceId: 901,
      customerSnapshot: { id: 52, code: "CUS-52" },
      projectSnapshot: { id: 101, code: "PRJ-101" },
      deviceSnapshot: { id: 901, code: "DEV-901" },
      scopeResolutionState: "OutOfScope",
      scopeStatus: "OutOfScope",
    })).toMatchObject({
      CustomerIdId: 52,
      CustomerCode: "CUS-52",
      ProjectIdId: 101,
      ProjectCode: "PRJ-101",
      DeviceIdId: 901,
      DeviceCode: "DEV-901",
      ScopeResolutionState: "OutOfScope",
    });
    expect(serializeTicketUpdate({ scopeStatus: "OutOfScope" })).not.toHaveProperty("ScopeStatus");
  });

  it("maps canonical ScopeResolutionState and leaves OutOfScope lookup snapshots empty", () => {
    const ticket = mapSharePointTicket({
      Id: 93,
      TicketCode: "TSS-2026-OUT-93",
      Subject: "Unknown serial",
      Status: "New",
      Channel: "Manual",
      SerialNumber: "UNKNOWN-SN",
      ScopeResolutionState: "OutOfScope",
      SeverityIdId: 15,
      Priority: "P2",
      TicketType: "Incident",
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
      SlaSnapshotJson: '{"policyCode":"Out of scope","state":"OnTrack"}',
    });

    expect(ticket).toMatchObject({
      scopeResolutionState: "OutOfScope",
      scopeStatus: "OutOfScope",
      serialNumber: "UNKNOWN-SN",
      severityId: 15,
      slaSnapshot: expect.objectContaining({ policyCode: "Out of scope" }),
    });
    expect(ticket.customerId).toBeUndefined();
    expect(ticket.projectId).toBeUndefined();
    expect(ticket.deviceId).toBeUndefined();
    expect(ticket.customerSnapshot).toBeUndefined();
    expect(ticket.projectSnapshot).toBeUndefined();
    expect(ticket.deviceSnapshot).toBeUndefined();
  });

  it("reads an OutOfScope Customer lookup and snapshot while leaving Project and Device empty", () => {
    const ticket = mapSharePointTicket({
      Id: 96,
      TicketCode: "TSS-2026-OUT-96",
      Subject: "Unknown serial with customer",
      Status: "New",
      Channel: "Manual",
      CustomerIdId: 52,
      CustomerCode: "CTIN-HN",
      CustomerId: { Id: 52, CustomerCode: "CTIN-HN" },
      CustomerSnapshotJson: JSON.stringify({ id: 52, code: "CTIN-HN", name: "CTIN Hà Nội" }),
      SerialNumber: "UNKNOWN-SN-CUSTOMER",
      ScopeResolutionState: "OutOfScope",
      SeverityIdId: 15,
      Priority: "P2",
      TicketType: "Incident",
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
    });

    expect(ticket).toMatchObject({
      customerId: 52,
      customerSnapshot: { id: 52, code: "CTIN-HN", name: "CTIN Hà Nội" },
      projectId: undefined,
      deviceId: undefined,
      serialNumber: "UNKNOWN-SN-CUSTOMER",
      scopeResolutionState: "OutOfScope",
    });
  });

  it("persists Corrected only in the canonical scope field", () => {
    const payload = serializeTicketCreate({
      id: 0,
      ticketCode: "TSS-2026-CORRECTED-01",
      subject: "Corrected scope",
      source: "Manual",
      status: "New",
      serialNumber: "SN-CORRECTED-01",
      scopeResolutionState: "Corrected",
      customerId: 52,
      projectId: 101,
      customerSnapshot: { id: 52, code: "CTIN-HN" },
      projectSnapshot: { id: 101, code: "DA-2026-001" },
      createdAt: new Date("2026-08-12T08:00:00.000Z"),
    });

    expect(payload).toMatchObject({ ScopeResolutionState: "Corrected" });
    expect(payload).not.toHaveProperty("ScopeStatus");
    expect(STANDARD_TICKET_SELECT_FIELDS).toContain("ScopeResolutionState");
    expect(STANDARD_TICKET_SELECT_FIELDS).not.toContain("ScopeStatus");
  });

  it("reads severity code and level from the expanded lookup instead of presenting its lookup ID", () => {
    const ticket = mapSharePointTicket({
      Id: 92,
      TicketCode: "TSS-2026-0092",
      Subject: "Severity lookup mapping",
      Status: "New",
      Channel: "Manual",
      CustomerIdId: 52,
      ProjectIdId: 101,
      SeverityId: { Id: 26, SeverityCode: "SVRT-04", Level: "Critical" },
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
    });

    expect(ticket).toMatchObject({
      severityId: 26,
      severityCode: "SVRT-04",
      severityLevel: "Critical",
    });
    expect(STANDARD_TICKET_SELECT_FIELDS).toContain("SeverityId/Level");
  });

  it("rejects a CustomerCode snapshot linked to a different CustomerId", () => {
    expect(() => serializeTicketCreate({
      id: 0,
      ticketCode: "TSS-2026-0002",
      subject: "Invalid customer identity",
      source: "Manual",
      status: "New",
      customerId: 52,
      projectId: 101,
      customerSnapshot: { id: 999, code: "WRONG-CUSTOMER" },
      createdAt: new Date("2026-08-12T08:00:00.000Z"),
    })).toThrow("CustomerCode snapshot does not belong to the selected CustomerId");
  });

  it("preserves the primary assignee display name and email for FRM consumers", () => {
    const ticket = mapSharePointTicket({
      Id: 28,
      TicketCode: "TSS-FRM-PREVIEW-28",
      Subject: "Preview data",
      Status: "Resolved",
      Channel: "Portal",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-12T08:00:00.000Z",
      PrimaryAssignee: { EMail: "engineer@ctin.vn", Title: "Nguyễn Văn Kỹ Sư" },
    });

    expect(ticket.primaryAssigneeId).toBe("engineer@ctin.vn");
    expect(ticket.primaryAssigneeName).toBe("Nguyễn Văn Kỹ Sư");
  });

  it("keeps legacy TechnologyKey out of the active TKT model and writes", () => {
    const ticket = mapSharePointTicket({
      Id: 29,
      TicketCode: "TSS-REP-QA-TKT-29",
      Subject: "Legacy technology data",
      Status: "Triage",
      Channel: "Portal",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
      TechnologyKey: "REACTJS",
    });

    expect(ticket).not.toHaveProperty("technologyKey");
    expect(serializeTicketUpdate({ subject: "Updated" })).not.toHaveProperty("TechnologyKey");
  });

  it("updates SharePoint title aliases and description together", () => {
    expect(serializeTicketUpdate({ subject: "Updated subject", description: "Updated description" })).toMatchObject({
      Title: "Updated subject",
      Subject: "Updated subject",
      Description: "Updated description",
    });
  });

  it("persists Pending approval state together with PendingApproval status", () => {
    expect(serializeTicketUpdate({ status: "PendingApproval" })).toMatchObject({
      Status: "PendingApproval",
      ApprovalStatus: "Pending",
    });
  });

  it("round-trips the three canonical rich-text resolution fields without using ResolutionSummary", () => {
    const ticket = mapSharePointTicket({
      Id: 40,
      TicketCode: "TSS-RESOLUTION-40",
      Subject: "Resolution content",
      Status: "InProgress",
      Channel: "Portal",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-11T08:00:00.000Z",
      RootCause: "<p>Lỗi cấu hình &amp; đồng bộ</p>",
      Workaround: "<div>Khởi động lại<br/>dịch vụ</div>",
      Resolution: "<p>Cập nhật cấu hình cuối cùng</p>",
      ResolutionSummary: "Giá trị cũ không được đọc",
    });

    expect(ticket).toMatchObject({
      rootCause: "Lỗi cấu hình & đồng bộ",
      workaround: "Khởi động lại\ndịch vụ",
      resolution: "Cập nhật cấu hình cuối cùng",
    });
    expect(serializeTicketUpdate({ rootCause: "", workaround: "Tạm", resolution: "Cuối" })).toEqual({
      RootCause: null,
      Workaround: "Tạm",
      Resolution: "Cuối",
    });
  });

  it("parses persisted snapshots returned from SharePoint rich-text Note columns", () => {
    const ticket = mapSharePointTicket({
      Id: 30,
      TicketCode: "TSS-REP-QA-TKT-30",
      Subject: "Ticket rich-text snapshot",
      Status: "New",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
      CustomerSnapshotJson: '<div class="ExternalClass">{&quot;id&quot;:1,&quot;code&quot;:&quot;CTIN&quot;}</div>',
      ProjectSnapshotJson: '<div class="ExternalClass">{&quot;id&quot;:2,&quot;code&quot;:&quot;DA-2026-001&quot;}</div>',
      SlaSnapshotJson: '<div class="ExternalClass">{&quot;policyCode&quot;:&quot;SLA-STD&quot;,&quot;state&quot;:&quot;On Track&quot;}</div>',
    });

    expect(ticket.customerSnapshot).toEqual({ id: 1, code: "CTIN" });
    expect(ticket.projectSnapshot).toEqual({ id: 2, code: "DA-2026-001" });
    expect(ticket.slaSnapshot).toMatchObject({ policyCode: "SLA-STD", state: "On Track" });
  });

  it("keeps a Ticket readable when the historical SLA snapshot is malformed", () => {
    const ticket = mapSharePointTicket({
      Id: 38,
      TicketCode: "TSS-REP-QA-TKT-38",
      Subject: "Ticket with invalid historical SLA snapshot",
      Status: "InProgress",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
      SlaSnapshotJson: "{invalid-json",
    });

    expect(ticket.ticketCode).toBe("TSS-REP-QA-TKT-38");
    expect(ticket.slaSnapshot).toBeUndefined();
  });

  it("parses persisted snapshots returned as HTML-encoded JSON without markup", () => {
    const ticket = mapSharePointTicket({
      Id: 31,
      TicketCode: "TSS-REP-QA-TKT-31",
      Subject: "Ticket encoded snapshot",
      Status: "New",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
      CustomerSnapshotJson: "&#123;&quot;id&quot;:1,&quot;code&quot;:&quot;CTIN&quot;&#125;",
    });

    expect(ticket.customerSnapshot).toEqual({ id: 1, code: "CTIN" });
  });

  it("normalizes confirmed legacy status values on read without changing canonical status values", () => {
    const ticket = mapSharePointTicket({
      Id: 32,
      TicketCode: "TSS-REP-QA-TKT-32",
      Subject: "Ticket legacy status",
      Status: "In Progress",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
    });

    expect(ticket.status).toBe("InProgress");
  });

  it("normalizes the retired To Do status to New on read", () => {
    const ticket = mapSharePointTicket({
      Id: 32,
      TicketCode: "TSS-REP-QA-TKT-32A",
      Subject: "Ticket legacy to do status",
      Status: "To Do",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
    });

    expect(ticket.status).toBe("New");
  });

  it("uses NotRequired for pre-approval tickets that predate ApprovalStatus", () => {
    const ticket = mapSharePointTicket({
      Id: 33,
      TicketCode: "TSS-REP-QA-TKT-33",
      Subject: "Ticket pre-approval field",
      Status: "In Progress",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      Created: "2026-08-05T08:00:00.000Z",
    });

    expect(ticket.approvalStatus).toBe("NotRequired");
  });

  it("rejects a PendingApproval ticket that has no ApprovalStatus", () => {
    expect(() => mapSharePointTicket({
      Id: 34,
      TicketCode: "TSS-REP-QA-TKT-34",
      Subject: "Ticket invalid approval state",
      Status: "PendingApproval",
      Channel: "Portal",
      RequesterEmail: "tester02@ctin.vn",
      CustomerIdId: 1,
      ProjectIdId: 2,
      Created: "2026-08-05T08:00:00.000Z",
    })).toThrow("PendingApproval but is missing required ApprovalStatus");
  });

  it("keeps a ticket readable when its requester email is absent", () => {
    const ticket = mapSharePointTicket({
      Id: 35,
      TicketCode: "TSS-REP-QA-TKT-35",
      Subject: "Ticket requester name only",
      Status: "New",
      Channel: "Portal",
      RequesterName: "Người yêu cầu cũ",
      CustomerIdId: 1,
      ProjectIdId: 2,
      ApprovalStatus: "NotRequired",
      Created: "2026-08-05T08:00:00.000Z",
    });

    expect(ticket.requesterEmail).toBeUndefined();
    expect(ticket.requesterName).toBe("Người yêu cầu cũ");
  });

  it("reports every invalid Ticket row in one mapping audit", () => {
    expect(() => mapSharePointTickets([
      {
        Id: 36,
        TicketCode: "TSS-REP-QA-TKT-36",
        Subject: "Invalid status",
        Status: "Unknown",
        Channel: "Portal",
        CustomerIdId: 1,
        ProjectIdId: 2,
        ApprovalStatus: "NotRequired",
        Created: "2026-08-05T08:00:00.000Z",
      },
      {
        Id: 37,
        TicketCode: "TSS-REP-QA-TKT-37",
        Subject: "Invalid scope status",
        Status: "New",
        Channel: "Portal",
        CustomerIdId: 1,
        ScopeResolutionState: "Unknown",
        ApprovalStatus: "NotRequired",
        Created: "2026-08-05T08:00:00.000Z",
      },
    ])).toThrow("TSS-REP-QA-TKT-36: Ticket has invalid Status 'Unknown'. | TSS-REP-QA-TKT-37: Ticket has invalid ScopeResolutionState 'Unknown'.");
  });
});
