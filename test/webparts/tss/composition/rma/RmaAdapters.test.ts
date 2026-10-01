import { RmaDirectoryAdapter } from "../../../../../src/webparts/tss/composition/rma/RmaDirectoryAdapter";
import { RmaNotificationAdapter } from "../../../../../src/webparts/tss/composition/rma/RmaNotificationAdapter";
import { RmaTicketAdapter } from "../../../../../src/webparts/tss/composition/rma/RmaTicketAdapter";
import { RmaMdmAdapter } from "../../../../../src/webparts/tss/composition/rma/RmaMdmAdapter";
import { ENV_TEAMS_APP_ID_TSS, ENV_WEBPART_ID } from "@config/EnvConfig";

describe("RMA composition adapters", () => {
  const ticketDeepLinkBase = `https://teams.microsoft.com/l/entity/${ENV_TEAMS_APP_ID_TSS}/${ENV_WEBPART_ID}?context=`;

  test("maps Ticket snapshots and appends an absolute idempotent Worklog link", async () => {
    const store = {
      getById: jest.fn().mockResolvedValue({
        id: 42, ticketCode: "TSS-0042", status: "Waiting", waitingReason: "Vendor", ticketType: "Incident",
        customerId: 2, projectId: 3, deviceId: 501, serialNumber: "OLD-01",
        assignedTeamKey: "TEAM-A", regionKey: "HN", primaryAssigneeId: "owner@ctin.vn",
        primaryAssigneeName: "Owner A", createdByEmail: "creator@ctin.vn",
        participants: [{ email: "member@ctin.vn", role: "Collaborator", isActive: true }],
        customerSnapshot: { id: 2, code: "CUS-02" }, projectSnapshot: { id: 3, code: "PRJ-03" },
        slaSnapshot: { state: "Running", resolutionDueAt: new Date("2026-08-30T08:00:00Z") },
      }),
      appendActivity: jest.fn().mockResolvedValue({ id: 1 }),
    };
    const adapter = new RmaTicketAdapter(store as any, "https://tenant.sharepoint.com/sites/tss/SitePages/App.aspx#/old");
    expect(await adapter.getById(42)).toMatchObject({
      id: 42, code: "TSS-0042", ticketType: "Incident", customerCode: "CUS-02", projectCode: "PRJ-03",
      slaState: "Running", slaDeadline: "2026-08-30T08:00:00.000Z",
    });
    await adapter.appendRmaActivity({
      rma: { id: 31, code: "RMA-31", ticketId: 42, status: "Draft" } as any,
      event: {
        eventType: "Created", actorEmailSnapshot: "actor@ctin.vn", occurredAt: "2026-08-28T08:00:00Z",
        operationKey: "root:Created", statusAfter: "Draft",
      } as any,
    });
    expect(store.appendActivity).toHaveBeenCalledWith({
      ticketId: 42,
      type: "Worklog",
      actorId: "actor@ctin.vn",
      occurredAt: new Date("2026-08-28T08:00:00Z"),
      content: "[RMA] RMA-31 - Created - Draft",
      linksJson: JSON.stringify([{
        url: "https://tenant.sharepoint.com/sites/tss/SitePages/App.aspx#/assets?section=rma&rmaId=31",
        label: "RMA-31",
      }]),
      idempotencyKey: "RMA:31:root:Created:TICKET",
      persistenceState: "Completed",
    });
  });

  test("creates only supported NotificationLog fields and never resends Sent rows", async () => {
    const sender = { sendEmail: jest.fn().mockResolvedValue(true) };
    const adapter = new RmaNotificationAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } },
      spHttpClient: {},
    } as any, sender);
    const getItems = jest.spyOn(adapter, "getItems").mockResolvedValue({ items: [], nextLink: undefined });
    const add = jest.spyOn(adapter, "addItem").mockResolvedValue({ Id: 71 } as any);
    const getById = jest.spyOn(adapter, "getItemById").mockResolvedValue({
      Id: 71, Title: "RMA-31-Created", TicketIdId: 42, IdempotencyKey: "key-1",
      Status: "Sent", RetryCount: 0, RecipientsJson: JSON.stringify([{ email: "owner@ctin.vn", displayName: "owner@ctin.vn" }]),
    });

    expect(await adapter.enqueue({
      idempotencyKey: "key-1", type: "Created", rmaCaseId: 31, ticketId: 42,
      recipientEmails: ["owner@ctin.vn"], variables: { projectId: 3, rmaCode: "RMA-31" },
    })).toEqual({ id: 71, created: true });
    expect(getItems).toHaveBeenCalledWith("TSS_NotificationLogs", expect.objectContaining({
      filter: "IdempotencyKey eq 'key-1'", top: 2,
    }));
    expect(add.mock.calls[0][1]).toEqual({
      Title: "Cập nhật RMA-31 - Đã tạo hồ sơ", TicketIdId: 42, ProjectIdId: 3,
      EntityKey: "RMA:31", IdempotencyKey: "key-1", SourceModule: "RMA",
      Channel: "Email", Status: "Pending", RetryCount: 0, MaxRetries: 3,
      RecipientsJson: JSON.stringify([{ email: "owner@ctin.vn", displayName: "owner@ctin.vn" }]),
    });
    expect(await adapter.dispatch([71])).toEqual({ sent: 0, failed: 0 });
    expect(sender.sendEmail).not.toHaveBeenCalled();
    expect(getById).toHaveBeenCalled();
  });

  test("renders RMA notifications with display names and Vietnamese business labels", async () => {
    const sender = { sendEmail: jest.fn().mockResolvedValue(true) };
    const adapter = new RmaNotificationAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } },
      spHttpClient: {},
    } as any, sender);
    const update = jest.spyOn(adapter, "updateItem").mockResolvedValue({});
    jest.spyOn(adapter, "getItemById").mockImplementation(async (listTitle: string) => {
      if (listTitle === "TSS_NotificationLogs") {
        return {
          Id: 72,
          Title: "RMA-31-GoodDeviceReceived",
          TicketIdId: 42,
          EntityKey: "RMA:31",
          IdempotencyKey: "RMA:31:receive:TICKET",
          Status: "Pending",
          RetryCount: 0,
          MaxRetries: 3,
          RecipientsJson: JSON.stringify([{ email: "owner@ctin.vn", displayName: "Nguyễn Văn Minh" }]),
        } as any;
      }
      if (listTitle === "TSS_RMACases") {
        return {
          Id: 31,
          Title: "RMA-31",
          Status: "GoodDeviceReceived",
          OutcomeType: "Replacement",
          OldSerialSnapshot: "OLD-01",
          NewSerialCandidate: "NEW-01",
          TicketId: { Id: 42, TicketCode: "TSS-202609-0008" },
          CustomerId: { Id: 2, CustomerCode: "CUS-02" },
          ProjectId: { Id: 3, ProjectCode: "PRJ-03" },
          OldDeviceId: { Id: 501, DeviceCode: "DEV-501" },
          OwnerId: { Id: 17, FullName: "Nguyễn Văn Minh", Email: "owner@ctin.vn" },
          VendorId: { Id: 7, VendorID: "VND-07", VendorName: "Cisco" },
          CustomerIdId: 2,
          ProjectIdId: 3,
          OldDeviceIdId: 501,
        } as any;
      }
      if (listTitle === "TSS_Customers") return { Id: 2, CustomerName: "Công ty CTIN" } as any;
      if (listTitle === "TSS_Projects") return { Id: 3, ProjectName: "Dự án hạ tầng mạng" } as any;
      if (listTitle === "TSS_Devices") return { Id: 501, DeviceName: "Router Cisco" } as any;
      return undefined as any;
    });

    await expect(adapter.dispatch([72])).resolves.toEqual({ sent: 1, failed: 0 });

    const payload = sender.sendEmail.mock.calls[0][0];
    expect(payload.subject).toBe("Cập nhật RMA-31 - Đã nhận thiết bị tốt");
    expect(payload.emailContent).toContain("Công ty CTIN");
    expect(payload.emailContent).toContain("Dự án hạ tầng mạng");
    expect(payload.emailContent).toContain("Router Cisco");
    expect(payload.emailContent).toContain("Đã nhận thiết bị tốt");
    expect(payload.emailContent).toContain("Thay thế");
    expect(payload.emailContent).not.toContain("GoodDeviceReceived");
    expect(payload.emailContent).not.toContain("RMA:31:receive:TICKET");
    expect(payload.emailContent).toContain("tss-standard-email");
    expect(payload.emailContent).toContain(ticketDeepLinkBase);
    expect(payload.emailContent).toContain("ticketDetail%3A42");
    expect(payload.emailContent).not.toContain("?ticketId=");
    expect(update).toHaveBeenCalledWith("TSS_NotificationLogs", 72, expect.objectContaining({ Status: "Sent" }));
  });

  test("filters Team Lead candidates by principal safety and rma.read scope", async () => {
    const employees = {
      findByEmail: jest.fn(), getById: jest.fn(), listActive: jest.fn(),
    } as any;
    const source = {
      listTeamLeadCandidates: jest.fn().mockResolvedValue([
        { principalType: "User", email: "USER@CTIN.VN", active: true, permissionSetCode: "TKT_TEAM_LEAD" },
        { principalType: "SupportTeam", email: "lead@ctin.vn", active: true, permissionSetCode: "TKT_TEAM_LEAD", teamRole: "Leader" },
        { principalType: "M365Group", email: "guessed@ctin.vn", active: true, permissionSetCode: "TKT_TEAM_LEAD", verifiedMail: false },
      ]),
    };
    const auth = { evaluate: jest.fn(async (email: string) => email !== "user@ctin.vn") } as any;
    const adapter = new RmaDirectoryAdapter(employees, source, auth);
    const result = await adapter.resolve({
      ownerEmail: "owner@ctin.vn", actorEmail: "actor@ctin.vn", assignedTeamKey: "TEAM-A",
      resource: { ticketId: 42, customerId: 2, projectId: 3 },
    } as any);
    expect(result.teamLeadEmails).toEqual(["lead@ctin.vn"]);
  });

  test("preserves Project device membership and writes the exact multi-lookup payload", async () => {
    const adapter = new RmaMdmAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } }, spHttpClient: {},
    } as any, { resolveDeviceBySerial: jest.fn() });
    jest.spyOn(adapter, "getItemById")
      .mockResolvedValueOnce({
        Id: 3, ProjectCode: "PRJ-03", ProjectName: "Project 03",
        CustomerId: { Id: 2 }, DeviceId: [{ Id: 501 }, { Id: 502 }], "@odata.etag": 'W/"7"',
      } as any)
      .mockResolvedValueOnce({
        Id: 3, ProjectCode: "PRJ-03", ProjectName: "Project 03",
        CustomerId: { Id: 2 }, DeviceId: [{ Id: 501 }, { Id: 502 }, { Id: 777 }], "@odata.etag": 'W/"8"',
      } as any);
    const merge = jest.spyOn(adapter as any, "mergeWithEtag").mockResolvedValue(undefined);
    const result = await adapter.ensureProjectDeviceMembership({ projectId: 3, deviceId: 777 });
    expect(merge).toHaveBeenCalledWith("TSS_Projects", 3, {
      DeviceIdId: { results: [501, 502, 777] },
    }, 'W/"7"');
    expect(result.value.deviceIds).toEqual([501, 502, 777]);
  });

  test("searches indexed Device fields and keeps only Devices linked to the Project", async () => {
    const adapter = new RmaMdmAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } }, spHttpClient: {},
    } as any, { resolveDeviceBySerial: jest.fn() });
    jest.spyOn(adapter, "getItemById").mockResolvedValue({
      Id: 3, ProjectCode: "PRJ-03", ProjectName: "Project 03",
      CustomerId: { Id: 2 }, DeviceId: [{ Id: 501 }, { Id: 502 }],
    } as any);
    const getItems = jest.spyOn(adapter, "getItems")
      .mockResolvedValueOnce({ items: [{
        Id: 501, DeviceCode: "DEV-501", DeviceName: "Router", SerialNumberNormalized: "SN-501",
        Status: "Operating", VendorId: { Id: 7, VendorName: "Cisco" },
      }, {
        Id: 999, DeviceCode: "DEV-999", DeviceName: "Router", SerialNumberNormalized: "SN-999",
        Status: "Operating", VendorId: { Id: 7, VendorName: "Cisco" },
      }], nextLink: undefined })
      .mockResolvedValueOnce({ items: [], nextLink: undefined })
      .mockResolvedValueOnce({ items: [], nextLink: undefined });

    await expect(adapter.searchProjectDevices(3, "DEV", 20)).resolves.toEqual([
      expect.objectContaining({ id: 501, code: "DEV-501", projectIds: [3] }),
    ]);
    expect(getItems.mock.calls.map(([, query]) => query.filter)).toEqual([
      "startswith(DeviceCode,'DEV')",
      "startswith(DeviceName,'DEV')",
      "startswith(SerialNumberNormalized,'DEV')",
    ]);
    getItems.mock.calls.forEach(([, query]) => expect(query).toEqual(expect.objectContaining({
      expand: ["VendorId"],
      top: 100,
    })));
  });

  test("skips active vendor rows missing required catalog fields", async () => {
    const adapter = new RmaMdmAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } }, spHttpClient: {},
    } as any, { resolveDeviceBySerial: jest.fn() });
    jest.spyOn(adapter, "getAllItems").mockResolvedValue([
      { Id: 12, VendorID: "CISCO", VendorName: "Cisco", IsActive: true },
      { Id: 33, VendorID: null, VendorName: null, IsActive: true },
      { Id: 34, VendorID: "", VendorName: "", IsActive: true },
    ] as any);
    const warning = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    try {
      await expect(adapter.listVendors()).resolves.toEqual([
        { id: 12, code: "CISCO", name: "Cisco", active: true },
      ]);
      expect(warning).toHaveBeenCalledWith("[RMA_VENDOR_CATALOG_INVALID_ROWS]", { itemIds: [33, 34] });
    } finally {
      warning.mockRestore();
    }
  });

  test("uses supported RMA MDM fields for Device and replacement lineage writes", async () => {
    const adapter = new RmaMdmAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } }, spHttpClient: {},
    } as any, { resolveDeviceBySerial: jest.fn() });
    jest.spyOn(adapter, "getFieldChoices").mockResolvedValue(["Operating", "Thay thế", "Trả lại", "Ngưng sử dụng"]);
    const getItems = jest.spyOn(adapter, "getItems")
      .mockResolvedValueOnce({ items: [], nextLink: undefined })
      .mockResolvedValueOnce({ items: [], nextLink: undefined })
      .mockResolvedValueOnce({ items: [{
        Id: 101, ReplacementKey: "RMA:31", RmaId: { Id: 31 }, TicketId: { Id: 42 },
        OldDeviceId: { Id: 501 }, NewDeviceId: { Id: 91 },
      }], nextLink: undefined });
    const add = jest.spyOn(adapter, "addItem").mockResolvedValue({ Id: 91 } as any);
    jest.spyOn(adapter, "getItemById").mockResolvedValue({
      Id: 91, DeviceCode: "RMA-31", DeviceName: "Router", SerialNumberNormalized: "NEW-01",
      Status: "Operating", PartNumber: "PN-1", InstallationLocation: "DC", VendorId: { Id: 7, VendorName: "Vendor" },
    } as any);
    await adapter.ensureReplacementDevice({
      rmaCaseId: 31, deviceCode: "RMA-31", deviceName: "Router", normalizedSerial: "new-01",
      sourceDeviceId: 501, partNumber: "PN-1", installationLocation: "DC", vendorId: 7, status: "Operating",
    });
    expect(add.mock.calls[0][0]).toBe("TSS_Devices");
    expect(add.mock.calls[0][1]).toMatchObject({
      DeviceCode: "RMA-31", SerialNumberNormalized: "NEW-01", VendorIdId: 7, Status: "Operating",
    });

    getItems.mockResolvedValueOnce({ items: [], nextLink: undefined });
    add.mockResolvedValueOnce({ Id: 101, ReplacementKey: "RMA:31" } as any);
    await adapter.ensureReplacementLineage({
      replacementKey: "RMA:31", rmaCaseId: 31, ticketId: 42, oldDeviceId: 501, newDeviceId: 91,
      ownerId: 17, replacementAt: "2026-08-28", receiveDate: "2026-08-27", rmaCreatedDate: "2026-08-20",
      rmaCaseNumber: "VRMA-31", newSerial: "NEW-01",
    });
    expect(add.mock.calls[1][0]).toBe("TSS_DeviceReplacements");
    expect(add.mock.calls[1][1]).toMatchObject({
      RmaIdId: 31, NewDeviceIdId: 91, OldDeviceIdId: 501, TicketIdId: 42,
      OwnerId: 17, ReplacementKey: "RMA:31",
    });
    expect(add.mock.calls[1][1]).not.toHaveProperty("OwnerIdId");
  });

  test("retires the old device after an RMA replacement", async () => {
    const adapter = new RmaMdmAdapter({
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } }, spHttpClient: {},
    } as any, { resolveDeviceBySerial: jest.fn().mockResolvedValue(undefined) });
    jest.spyOn(adapter, "getFieldChoices").mockResolvedValue(["Operating", "Thay thế", "Ngưng sử dụng"]);
    jest.spyOn(adapter, "getItemById")
      .mockResolvedValueOnce({
        Id: 501, DeviceCode: "DEV-501", DeviceName: "Router", SerialNumberNormalized: "OLD-01",
        Status: "Operating", VendorId: { Id: 7, VendorName: "Vendor" }, "@odata.etag": 'W/"1"',
      } as any)
      .mockResolvedValueOnce({
        Id: 501, DeviceCode: "DEV-501", DeviceName: "Router", SerialNumberNormalized: "OLD-01",
        Status: "Ngưng sử dụng", VendorId: { Id: 7, VendorName: "Vendor" },
      } as any);
    const mergeWithEtag = jest.spyOn(adapter as any, "mergeWithEtag").mockResolvedValue(undefined);

    await expect(adapter.ensureOldDeviceReplaced(501)).resolves.toMatchObject({
      value: { id: 501, status: "Retired" },
      changed: true,
    });
    expect(mergeWithEtag).toHaveBeenCalledWith("TSS_Devices", 501, { Status: "Ngưng sử dụng" }, 'W/"1"');
  });
});
