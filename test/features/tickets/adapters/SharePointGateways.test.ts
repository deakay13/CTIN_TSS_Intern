import {
  SharePointTicketCatalogGateway,
  SharePointTicketActivityQuery,
  SharePointTicketActivityAttachmentGateway,
  SharePointTicketSlaReadGateway,
  SharePointTicketWorkflowCapabilities,
} from "../../../../src/features/tickets";
import type { ITicketAccessGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import type { ITicketActor, ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import { toPlainActivityText } from "@features/tickets/adapters/sharepointAdapter/sharePointActivityText";

describe("SharePoint Gateways Unit Test Suite", () => {
  const dummyContext: any = {
    pageContext: {
      web: {
        absoluteUrl: "https://ctin.sharepoint.com/sites/tss",
      },
    },
    spHttpClient: {
      get: jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ value: [] as any[] }),
      }),
      post: jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ value: [] as any[] }),
      }),
    },
  };

  describe("SharePointTicketCatalogGateway", () => {
    it("loads only active ticket channels in configured display order", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValue([{
        Id: 7,
        Title: "Điện thoại",
        ChannelCode: "Phone",
        IsActive: true,
        SortOrder: 30,
      }]);

      await expect(catalog.getTicketChannels()).resolves.toEqual([{
        id: 7,
        code: "Phone",
        label: "Điện thoại",
      }]);
      expect(getAllItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "IsActive eq 1",
        orderBy: [{ field: "SortOrder", ascending: true }, { field: "Title", ascending: true }],
        top: 200,
      }));
    });

    it("does not synthesize priorities or ticket types when SharePoint returns no rows", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const priorities = await catalog.getPriorities();
      const ticketTypes = await catalog.getTicketTypes();

      expect(priorities).toEqual([]);
      expect(ticketTypes).toEqual([]);
    });

    it("handles customer and project list queries gracefully", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const customers = await catalog.getCustomers();
      const projects = await catalog.getProjects(1);

      expect(Array.isArray(customers)).toBe(true);
      expect(Array.isArray(projects)).toBe(true);
    });

    it("uses the SharePoint customer item Id as CustomerId and keeps CustomerCode as metadata", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValue([{
        Id: 52,
        CustomerCode: "CTIN-HN",
        CustomerName: "CTIN Hà Nội",
        CustomerEmail: "support@ctin.vn",
        Region: "Bắc",
        IsActive: true,
      }]);

      await expect(catalog.getCustomers()).resolves.toEqual([{
        id: 52,
        code: "CTIN-HN",
        name: "CTIN Hà Nội",
        email: "support@ctin.vn",
        region: "Bắc",
        isActive: true,
      }]);
      expect(getAllItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          select: ["Id", "CustomerCode", "CustomerName", "CustomerEmail", "Region", "IsActive"],
        }),
      );
    });

    it("loads started projects and marks expired projects as inactive options", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const now = new Date();
      const past = new Date(now.getTime() - 86400000 * 10).toISOString();
      const future = new Date(now.getTime() + 86400000 * 10).toISOString();
      const expired = new Date(now.getTime() - 86400000 * 2).toISOString();

      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValue([
        {
          Id: 101,
          CustomerId: { Id: 52 },
          ProjectCode: "DA-2026-001",
          ProjectName: "Dự án Bảo trì Hệ thống Mạng VNPT 2026",
          Region: "Miền Bắc",
          ServiceStartDate: past,
          ServiceEndDate: future,
        },
        {
          Id: 102,
          CustomerId: { Id: 52 },
          ProjectCode: "EXPIRED-001",
          ProjectName: "Expired project",
          ServiceStartDate: past,
          ServiceEndDate: expired,
        },
        {
          Id: 103,
          CustomerId: { Id: 52 },
          ProjectCode: "FUTURE-001",
          ProjectName: "Future project",
          ServiceStartDate: future,
          ServiceEndDate: future,
        },
      ]);

      const projects = await catalog.getProjects(52);

      expect(projects).toEqual([
        {
          id: 101,
          customerId: 52,
          code: "DA-2026-001",
          name: "Dự án Bảo trì Hệ thống Mạng VNPT 2026",
          region: "Miền Bắc",
          serviceEndDate: future,
          isActive: true,
        },
        {
          id: 102,
          customerId: 52,
          code: "EXPIRED-001",
          name: "Expired project",
          region: undefined,
          serviceEndDate: expired,
          isActive: false,
        },
      ]);
      expect(getAllItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          filter: "CustomerIdId eq 52 and IsActive eq 1",
          expand: ["CustomerId", "DeviceId"],
          select: ["Id", "CustomerId/Id", "ProjectCode", "ProjectName", "Region", "DeviceId/Id", "ServiceStartDate", "ServiceEndDate", "IsActive"],
        }),
      );
    });

    it("loads every active device attached to a project through LookupMulti DeviceId", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getItemById = jest.spyOn(catalog, "getItemById").mockResolvedValue({
        Id: 101,
        DeviceId: [{ Id: 901 }, { Id: 902 }, { Id: 903 }],
      });
      const getItems = jest.spyOn(catalog, "getItems").mockResolvedValue({
        items: [{
          Id: 901,
          DeviceCode: "DEV-RTR-01",
          DeviceName: "Core Router",
          SerialNumberNormalized: "SN-RTR-12345",
          Status: "Operating",
        }, {
          Id: 902,
          DeviceCode: "DEV-SW-02",
          DeviceName: "Access Switch",
          SerialNumberNormalized: "SN-SW-67890",
          Status: "Đang hoạt động",
        }, {
          Id: 903,
          DeviceCode: "DEV-OLD-03",
          DeviceName: "Retired Device",
          SerialNumberNormalized: "SN-OLD-00001",
          Status: "Ngừng hoạt động",
        }],
      });

      const devices = await catalog.getDevices(101);
      expect(devices).toEqual([
        {
          id: 901,
          projectId: 101,
          code: "DEV-RTR-01",
          name: "Core Router",
          serialNumber: "SN-RTR-12345",
          isActive: true,
        },
        {
          id: 902,
          projectId: 101,
          code: "DEV-SW-02",
          name: "Access Switch",
          serialNumber: "SN-SW-67890",
          isActive: true,
        },
      ]);
      expect(getItemById).toHaveBeenCalledTimes(1);
      expect(getItems).toHaveBeenCalledTimes(1);
      expect(getItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          filter: "(Id eq 901 or Id eq 902 or Id eq 903)",
          top: 50,
        }),
      );
      expect(getItems.mock.calls[0][1].filter).not.toContain("Status eq");
    });

    it("loads project device details in pages of at most fifty IDs", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const devices = Array.from({ length: 51 }, (_, index) => ({
        Id: index + 1,
        DeviceCode: `TB-${String(index + 1).padStart(3, "0")}`,
        DeviceName: `Thiết bị ${index + 1}`,
        SerialNumberNormalized: `SN-${index + 1}`,
        Status: "Operating",
      }));
      jest.spyOn(catalog, "getItemById").mockResolvedValue({
        Id: 101,
        DeviceId: devices.map(({ Id }) => ({ Id })),
      });
      const getItems = jest.spyOn(catalog, "getItems").mockImplementation((_listTitle, query) => {
        const requestedIds = Array.from(String(query.filter).matchAll(/Id eq (\d+)/g))
          .map((match) => Number(match[1]));
        return Promise.resolve({ items: devices.filter((device) => requestedIds.includes(device.Id)) });
      });

      const firstPage = await catalog.getDevicePage(101, "");
      const secondPage = await catalog.getDevicePage(101, "", firstPage.nextLink);

      expect(firstPage.items).toHaveLength(50);
      expect(firstPage.nextLink).toBe("50");
      expect(secondPage.items).toEqual([expect.objectContaining({ id: 51 })]);
      expect(secondPage.nextLink).toBeUndefined();
      expect(getItems).toHaveBeenCalledTimes(2);
      expect(getItems.mock.calls[0][1].filter).toMatch(/^\(Id eq /);
      expect(getItems.mock.calls[0][1].filter).not.toContain("Status eq");
      expect(getItems.mock.calls[0][1].filter.match(/Id eq/g)).toHaveLength(50);
    });

    it("resolves an active device through an expired project for explicit selection", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const now = new Date();
      const past = new Date(now.getTime() - 86400000 * 10).toISOString();

      const getAllItems = jest.spyOn(catalog, "getAllItems")
        .mockResolvedValueOnce([
          {
            Id: 901,
            DeviceCode: "DEV-RTR-01",
            DeviceName: "Router trung tâm",
            SerialNumberNormalized: "SN-RTR-12345",
            Status: "Operating",
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            Id: 101,
            ProjectCode: "DA-2026-001",
            CustomerId: { Id: 52 },
            DeviceId: { Id: 901 },
            ServiceStartDate: past,
            ServiceEndDate: new Date(now.getTime() - 86400000 * 2).toISOString(),
          },
        ]);

      const result = await catalog.resolveDeviceBySerial("SN-RTR-12345");
      expect(result).toEqual({
        id: 901,
        projectId: 101,
        customerId: 52,
        code: "DEV-RTR-01",
        name: "Router trung tâm",
        serialNumber: "SN-RTR-12345",
        projects: [{
          id: 101,
          customerId: 52,
          code: "DA-2026-001",
          name: undefined,
          serviceStartDate: past,
          serviceEndDate: new Date(now.getTime() - 86400000 * 2).toISOString(),
          isActive: false,
        }],
      });
      expect(getAllItems.mock.calls[0][1]?.filter).toMatch(/^SerialNumberNormalized eq /);
      expect(getAllItems.mock.calls[0][1]?.filter).not.toContain("Status eq");
      expect(getAllItems.mock.calls[1][1]).toEqual(expect.objectContaining({
        filter: "DeviceId/Id eq 901",
      }));
      expect(getAllItems.mock.calls[2][1]).toEqual(expect.objectContaining({
        filter: expect.stringContaining("ServiceStartDate le datetime'"),
      }));
      expect(getAllItems.mock.calls[2][1]?.filter).not.toContain("DeviceIdId eq");
    });

    it("resolves a serial through an active Project-PO-Device relation when Project service dates are blank", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems")
        .mockResolvedValueOnce([{
          Id: 901,
          DeviceCode: "CQKSYL4",
          DeviceName: "Thiết bị Nhà Bè",
          SerialNumberNormalized: "CQKSYL4",
          Status: "Operating",
        }])
        .mockResolvedValueOnce([{
          Id: 4692,
          ProjectId: { Id: 147 },
          DeviceId: { Id: 901 },
          IsActive: true,
        }])
        .mockResolvedValueOnce([{
          Id: 147,
          ProjectCode: "5HD26016",
          ProjectName: "Nhà Bè",
          CustomerId: { Id: 52 },
          ServiceStartDate: null,
          ServiceEndDate: null,
          IsActive: true,
        }]);

      await expect(catalog.resolveDeviceBySerial("CQKSYL4")).resolves.toEqual({
        id: 901,
        projectId: 147,
        customerId: 52,
        code: "CQKSYL4",
        name: "Thiết bị Nhà Bè",
        serialNumber: "CQKSYL4",
        projects: [{
          id: 147,
          customerId: 52,
          code: "5HD26016",
          name: "Nhà Bè",
          serviceStartDate: undefined,
          serviceEndDate: undefined,
          isActive: true,
        }],
      });
      expect(getAllItems.mock.calls[1][1]).toEqual(expect.objectContaining({
        filter: "DeviceId/Id eq 901",
        expand: ["ProjectId", "DeviceId"],
      }));
      expect(getAllItems.mock.calls[2][1]).toEqual(expect.objectContaining({
        filter: "(Id eq 147)",
      }));
    });

    it("selects the project with the latest service start when a serial belongs to multiple eligible projects", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const today = new Date().toISOString().slice(0, 10);
      const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);

      jest.spyOn(catalog, "getAllItems")
        .mockResolvedValueOnce([
          {
            Id: 901,
            DeviceCode: "DEV-RTR-01",
            SerialNumberNormalized: "SN-RTR-12345",
            Status: "Operating",
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            Id: 101,
            ProjectCode: "DA-2026-001",
            CustomerId: { Id: 51 },
            DeviceId: { Id: 901 },
            ServiceStartDate: "2020-01-01",
            ServiceEndDate: today,
          },
          {
            Id: 102,
            ProjectCode: "DA-2026-002",
            CustomerId: { Id: 52 },
            DeviceId: { Id: 901 },
            ServiceStartDate: today,
            ServiceEndDate: "2099-12-31",
          },
        ]);

      await expect(catalog.resolveDeviceBySerial("SN-RTR-12345")).resolves.toEqual({
        id: 901,
        projectId: 102,
        customerId: 52,
        code: "DEV-RTR-01",
        name: undefined,
        serialNumber: "SN-RTR-12345",
        projects: [{
          id: 102,
          customerId: 52,
          code: "DA-2026-002",
          name: undefined,
          serviceStartDate: today,
          serviceEndDate: "2099-12-31",
          isActive: true,
        }, {
          id: 101,
          customerId: 51,
          code: "DA-2026-001",
          name: undefined,
          serviceStartDate: "2020-01-01",
          serviceEndDate: today,
          isActive: true,
        }],
      });
      expect(warn).toHaveBeenCalledWith("[TKT_SERIAL_LOOKUP_MULTIPLE_PROJECTS]", expect.objectContaining({
        selectedProjectId: 102,
        candidateProjectIds: [102, 101],
        selectionRule: "latest-service-start-then-highest-id",
      }));
      warn.mockRestore();
    });

    it("filters serial suggestions by any substring with a bounded result", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getItems = jest.spyOn(catalog, "getItems").mockResolvedValue({ items: [{
        Id: 901,
        DeviceCode: "DEV-RTR-01",
        DeviceName: "Router trung tâm",
        SerialNumberNormalized: "SN-RTR-12345",
        Status: "Operating",
      }] });

      await expect(catalog.searchDevicesBySerial("sn-rtr")).resolves.toEqual([expect.objectContaining({
        id: 901,
        serialNumber: "SN-RTR-12345",
      })]);
      expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "substringof('SN-RTR',SerialNumberNormalized)",
        top: 20,
      }));
      await catalog.searchDevicesBySerial("12345");
      expect(getItems.mock.calls[1][1]).toEqual(expect.objectContaining({
        filter: "substringof('12345',SerialNumberNormalized)",
      }));
      await expect(catalog.searchDevicesBySerial("sn")).resolves.toEqual([]);
      expect(getItems).toHaveBeenCalledTimes(2);
    });

    it("prioritizes an exact serial before other contains matches", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      jest.spyOn(catalog, "getItems").mockResolvedValue({ items: [
        { Id: 902, DeviceCode: "DEV-OTHER", SerialNumberNormalized: "X-SN-RTR-12345", Status: "Operating" },
        { Id: 901, DeviceCode: "DEV-EXACT", SerialNumberNormalized: "SN-RTR-12345", Status: "Operating" },
      ] });

      await expect(catalog.searchDevicesBySerial("sn-rtr-12345")).resolves.toEqual([
        expect.objectContaining({ id: 901, serialNumber: "SN-RTR-12345" }),
        expect.objectContaining({ id: 902, serialNumber: "X-SN-RTR-12345" }),
      ]);
    });

    it("falls back to an indexed serial prefix query when SharePoint rejects a contains query", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getItems = jest.spyOn(catalog, "getItems").mockImplementation((_listTitle, query) => {
        if (String(query.filter).startsWith("substringof")) return Promise.reject(new Error(
          "The attempted operation is prohibited because it exceeds the list view threshold. Microsoft.SharePoint.SPQueryThrottledException",
        ));
        return Promise.resolve({ items: [{
          Id: 3,
          DeviceCode: "DEV-RTR-01",
          DeviceName: "Router trung tâm",
          SerialNumberNormalized: "SN-RTR-12345",
          Status: "Operating",
        }] });
      });

      await expect(catalog.searchDevicesBySerial("12345")).resolves.toEqual([expect.objectContaining({
        id: 3,
        serialNumber: "SN-RTR-12345",
      })]);
      expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "SerialNumberNormalized ge '12345' and SerialNumberNormalized lt '12346'",
        top: 20,
      }));
      expect(getItems.mock.calls.some(([, query]) => String(query.filter).startsWith("Id ge "))).toBe(false);
    });

    it("filters inactive serial matches locally without adding Status to the large-list query", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValueOnce([{
        Id: 901,
        DeviceCode: "DEV-RTR-01",
        SerialNumberNormalized: "SN-RTR-12345",
        Status: "Retired",
      }]);

      await expect(catalog.resolveDeviceBySerial("SN-RTR-12345")).resolves.toBeUndefined();
      expect(getAllItems).toHaveBeenCalledTimes(1);
      expect(getAllItems.mock.calls[0][1]?.filter).toBe("SerialNumberNormalized eq 'SN-RTR-12345'");
    });

    it("can recover a previously stored serial after an authorized Ticket scope correction", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValueOnce([]);
      const getItems = jest.spyOn(catalog, "getItems").mockResolvedValue({
        items: [{
          Id: 701,
          SerialNumber: "SN-NEW-701",
          ScopeResolutionState: "Matched",
          CustomerId: { Id: 52 },
          ProjectId: { Id: 101 },
          DeviceId: { Id: 901 },
          CustomerCode: "CUS-52",
          ProjectCode: "PRJ-101",
          DeviceCode: "DEV-901",
          Created: "2026-08-27T08:00:00.000Z",
        }],
      });

      await expect(catalog.resolveDeviceBySerial("SN-NEW-701")).resolves.toEqual({
        id: 901,
        projectId: 101,
        customerId: 52,
        code: "DEV-901",
        name: "DEV-901",
        serialNumber: "SN-NEW-701",
        projects: [{
          id: 101,
          customerId: 52,
          code: "PRJ-101",
          name: "PRJ-101",
        }],
      });
      expect(getAllItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "SerialNumberNormalized eq 'SN-NEW-701'",
      }));
      expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        filter: "SerialNumber eq 'SN-NEW-701'",
        top: 20,
      }));
    });

    it("reuses a corrected serial even when the Ticket keeps its OutOfScope SLA state", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      jest.spyOn(catalog, "getAllItems").mockResolvedValueOnce([]);
      jest.spyOn(catalog, "getItems").mockResolvedValue({
        items: [{
          Id: 703,
          SerialNumber: "SN-OUT-CORRECTED-703",
          ScopeResolutionState: "OutOfScope",
          CustomerId: { Id: 52 },
          ProjectId: { Id: 101 },
          DeviceId: { Id: 901 },
          CustomerCode: "CUS-52",
          ProjectCode: "PRJ-101",
          DeviceCode: "DEV-901",
          Created: "2026-08-27T08:00:00.000Z",
        }],
      });

      await expect(catalog.resolveDeviceBySerial("SN-OUT-CORRECTED-703")).resolves.toEqual(expect.objectContaining({
        id: 901,
        projectId: 101,
        customerId: 52,
        serialNumber: "SN-OUT-CORRECTED-703",
      }));
    });

    it("fails fast when Ticket history is queried before the canonical scope migration", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      jest.spyOn(catalog, "getAllItems").mockResolvedValueOnce([]);
      const schemaError = new Error("The field or property 'ScopeResolutionState' does not exist.");
      const getItems = jest.spyOn(catalog, "getItems").mockRejectedValueOnce(schemaError);

      await expect(catalog.resolveDeviceBySerial("SN-LEGACY-702")).rejects.toBe(schemaError);
      expect(getItems).toHaveBeenCalledTimes(1);
      expect(getItems.mock.calls[0][1]).toEqual(expect.objectContaining({
        select: expect.arrayContaining(["ScopeResolutionState"]),
      }));
      expect(getItems.mock.calls[0][1]).toEqual(expect.objectContaining({
        select: expect.not.arrayContaining(["ScopeStatus"]),
      }));
    });

    it("lists requester email suggestions ordered by most recently used, without a server-side $orderby", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValue([
        { Id: 1, Email: "old@vnpt.vn", RequesterDisplayName: "Cũ", CustomerCode: "KH-OLD", LastUsedAt: "2026-01-01T00:00:00.000Z" },
        { Id: 2, Email: "new@vnpt.vn", RequesterDisplayName: "Mới", CustomerCode: "KH-NEW", LastUsedAt: "2026-09-01T00:00:00.000Z" },
      ]);

      await expect(catalog.getRequesterEmailSuggestions()).resolves.toEqual([
        { email: "new@vnpt.vn", displayName: "Mới", customerCode: "KH-NEW" },
        { email: "old@vnpt.vn", displayName: "Cũ", customerCode: "KH-OLD" },
      ]);
      expect(getAllItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        select: ["Id", "Email", "RequesterDisplayName", "CustomerCode", "LastUsedAt"],
        top: 200,
      }));
      expect(getAllItems.mock.calls[0][1]).not.toHaveProperty("orderBy");
    });

    it("skips a malformed row missing Email and falls back to Email as the display name when RequesterDisplayName is blank", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      jest.spyOn(catalog, "getAllItems").mockResolvedValue([
        { Id: 1, Email: "", RequesterDisplayName: "Không có email", LastUsedAt: "2026-01-01T00:00:00.000Z" },
        { Id: 2, Email: "no-name@vnpt.vn", RequesterDisplayName: undefined, LastUsedAt: "2026-01-02T00:00:00.000Z" },
      ]);

      await expect(catalog.getRequesterEmailSuggestions()).resolves.toEqual([
        { email: "no-name@vnpt.vn", displayName: "no-name@vnpt.vn", customerCode: undefined },
      ]);
    });

    it("updates the existing row when saving a requester email suggestion that already exists", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      jest.spyOn(catalog, "getAllItems").mockResolvedValueOnce([{ Id: 9, Email: "contact@vnpt.vn", UsedCount: 2 }]);
      const updateItem = jest.spyOn(catalog, "updateItem").mockResolvedValue({});
      const addItem = jest.spyOn(catalog, "addItem");

      const result = await catalog.saveRequesterEmailSuggestion({
        email: "Contact@VNPT.vn",
        displayName: "VNPT Hà Nội",
        customerCode: "kh-vnpt",
      });

      expect(result).toEqual({ email: "contact@vnpt.vn", displayName: "VNPT Hà Nội", customerCode: "KH-VNPT" });
      expect(addItem).not.toHaveBeenCalled();
      expect(updateItem).toHaveBeenCalledWith(expect.any(String), 9, expect.objectContaining({
        Email: "contact@vnpt.vn",
        RequesterDisplayName: "VNPT Hà Nội",
        CustomerCode: "KH-VNPT",
        UsedCount: 3,
      }));
    });

    it("inserts a new row when saving a requester email suggestion for an unseen email", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      jest.spyOn(catalog, "getAllItems").mockResolvedValue([]);
      const addItem = jest.spyOn(catalog, "addItem").mockResolvedValue({ Id: 15 });
      const updateItem = jest.spyOn(catalog, "updateItem");

      const result = await catalog.saveRequesterEmailSuggestion({ email: "new@customer.vn", displayName: "Khách mới" });

      expect(result).toEqual({ email: "new@customer.vn", displayName: "Khách mới", customerCode: undefined });
      expect(updateItem).not.toHaveBeenCalled();
      expect(addItem).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
        Email: "new@customer.vn",
        RequesterDisplayName: "Khách mới",
        UsedCount: 1,
      }));
    });

    it("falls back to updating the row created by a concurrent request when insert fails", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems")
        .mockResolvedValueOnce([]) // no existing row on first read
        .mockResolvedValueOnce([{ Id: 21, Email: "race@customer.vn", UsedCount: 1 }]); // created by another tab meanwhile
      const raceError = new Error("Duplicate Email");
      const addItem = jest.spyOn(catalog, "addItem").mockRejectedValueOnce(raceError);
      const updateItem = jest.spyOn(catalog, "updateItem").mockResolvedValue({});

      const result = await catalog.saveRequesterEmailSuggestion({ email: "race@customer.vn", displayName: "Race" });

      expect(result).toEqual({ email: "race@customer.vn", displayName: "Race", customerCode: undefined });
      expect(addItem).toHaveBeenCalledTimes(1);
      expect(getAllItems).toHaveBeenCalledTimes(2);
      expect(updateItem).toHaveBeenCalledWith(expect.any(String), 21, expect.objectContaining({ Email: "race@customer.vn" }));
    });
  });

  describe("SharePointTicketActivityQuery", () => {
    it("normalizes SharePoint rich text before activities reach the Ticket timeline", () => {
      expect(toPlainActivityText(
        '<div class="ExternalClass45D778D526F0437CA7342458D3AC8BF">TKT DONE&#58; hoàn tất &amp; xác nhận</div>',
      )).toBe("TKT DONE: hoàn tất & xác nhận");
      expect(toPlainActivityText("<div>Dòng 1<br>Dòng 2</div>"))
        .toBe("Dòng 1\nDòng 2");
    });

    it("queries activity logs by ticketId and returns empty array on empty response", async () => {
      const activityQuery = new SharePointTicketActivityQuery(dummyContext);
      const logs = await activityQuery.list(101);

      expect(Array.isArray(logs)).toBe(true);
    });

    it("returns empty array for invalid ticketId", async () => {
      const activityQuery = new SharePointTicketActivityQuery(dummyContext);
      const logs = await activityQuery.list(0);

      expect(logs).toEqual([]);
    });

    it("keeps an RMA activity actionable when SharePoint omits its Content", async () => {
      const activityQuery = new SharePointTicketActivityQuery(dummyContext);
      const getItems = jest.spyOn(activityQuery, "getItems").mockResolvedValue({
        items: [{
          Id: 901,
          ActivityType: "Worklog",
          OccurredAt: "2026-09-04T01:02:03.000Z",
          IdempotencyKey: "RMA:4:rma-ui-4-return:DefectiveDeviceReturned:TICKET",
          LinksJson: JSON.stringify([{
            label: "RMA-20260903-OPEN5C59",
            url: "https://test.local/sites/tss#/assets?section=rma&rmaId=4",
          }]),
          PersistenceState: "Completed",
          Author: { EMail: "engineer@ctin.vn" },
        }],
      });

      const logs = await activityQuery.list(42);

      expect(logs[0]).toEqual(expect.objectContaining({
        id: 901,
        idempotencyKey: "RMA:4:rma-ui-4-return:DefectiveDeviceReturned:TICKET",
        content: "[RMA] RMA-20260903-OPEN5C59 - DefectiveDeviceReturned",
      }));
      expect(getItems.mock.calls[0][1]).toEqual(expect.objectContaining({
        select: expect.arrayContaining(["IdempotencyKey"]),
      }));
    });
  });

  describe("SharePointTicketActivityAttachmentGateway", () => {
    it("uses the Activity item as the native attachment owner", async () => {
      const gateway = new SharePointTicketActivityAttachmentGateway(dummyContext);
      const list = jest.fn().mockResolvedValue([]);
      const upload = jest.fn().mockResolvedValue({
        fileName: "evidence.pdf",
        serverRelativeUrl: "/evidence.pdf",
        absoluteUrl: "https://ctin.example/evidence.pdf",
      });
      (gateway as any).getAttachments = list;
      (gateway as any).uploadAttachment = upload;

      await gateway.list(42);
      await gateway.upload(42, "evidence.pdf", new ArrayBuffer(1));

      expect(list).toHaveBeenCalledWith("TSS_TicketActivities", 42);
      expect(upload).toHaveBeenCalledWith("TSS_TicketActivities", 42, "evidence.pdf", expect.any(ArrayBuffer));
    });
  });

  describe("SharePointTicketSlaReadGateway", () => {
    it("does not synthesize an SLA snapshot on empty response", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const snapshot = await slaRead.get(101);

      expect(snapshot).toBeUndefined();
    });

    it("loads SLA definitions directly instead of selecting unsupported lookup subfields", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const getAllItems = jest.spyOn(slaRead, "getAllItems")
        .mockResolvedValueOnce([{
          Id: 201,
          TicketId: { Id: 101 },
          SLADefinitionId: { Id: 301 },
          PolicyRevisionLabel: "3.0",
          SlaStatus: "On Track",
          ResponseDueAt: "2026-08-08T10:00:00.000Z",
        }])
        .mockResolvedValueOnce([{
          Id: 301,
          SlaCode: "SLA-P2",
          OData__UIVersionString: "4.0",
        }]);

      const result = await slaRead.getMany([101]);

      expect(result.snapshots.get(101)).toEqual(expect.objectContaining({
        policyCode: "SLA-P2",
        policyRevisionLabel: "3.0",
        policyVersion: 3,
        state: "OnTrack",
      }));
      expect(getAllItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          select: ["Id", "SlaCode", "OData__UIVersionString"],
        }),
      );
    });

    it("chunks SLA reads to at most twenty Ticket IDs", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const getAllItems = jest.spyOn(slaRead, "getAllItems").mockResolvedValue([]);
      const ticketIds = Array.from({ length: 45 }, (_, i) => i + 1);

      await slaRead.getMany(ticketIds);

      expect(getAllItems).toHaveBeenCalledTimes(3);
    });

    it("keeps valid snapshots when another SLA row is invalid", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      jest.spyOn(slaRead, "getAllItems")
        .mockResolvedValueOnce([
          {
            Id: 201,
            TicketId: { Id: 101 },
            SLADefinitionId: { Id: 301 },
            PolicyRevisionLabel: "3.0",
            SlaStatus: "On Track",
            ResponseDueAt: "2026-08-08T10:00:00.000Z",
          },
          {
            Id: 202,
            TicketId: { Id: 102 },
            SLADefinitionId: { Id: 302 },
            PolicyRevisionLabel: "3.0",
            SlaStatus: "On Track",
            ResponseDueAt: "2026-08-08T10:00:00.000Z",
          },
        ])
        .mockResolvedValueOnce([
          {
            Id: 301,
            SlaCode: "SLA-P2",
            OData__UIVersionString: "4.0",
          },
        ]);

      const result = await slaRead.getMany([101, 102]);

      expect(result.snapshots.get(101)).toBeDefined();
      expect(result.snapshots.get(102)).toBeUndefined();
      expect(result.issues.get(102)).toEqual(
        expect.objectContaining({
          state: "Invalid",
          message: "SLA Definition #302 was not found for Ticket #102.",
        }),
      );
    });

    it("returns Unavailable issues instead of rejecting the whole batch", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      jest.spyOn(slaRead, "getAllItems").mockRejectedValue(new Error("SharePoint timeout"));

      const result = await slaRead.getMany([101]);

      expect(result.snapshots.size).toBe(0);
      expect(result.issues.get(101)).toEqual(
        expect.objectContaining({
          state: "Unavailable",
          message: "SharePoint timeout",
        }),
      );
    });
  });

  describe("SharePointTicketWorkflowCapabilities", () => {
    const mockActor: ITicketActor = {
      userId: "tech@ctin.vn",
      email: "tech@ctin.vn",
      roles: ["Engineer"],
    };

    const mockTicket: ITicketReadModel = {
      id: 101,
      ticketCode: "TKT-101",
      subject: "Test",
      status: "InProgress",
      approvalStatus: "NotRequired",
      assignedTeamId: 1,
      primaryAssigneeId: "10",
      primaryAssigneeName: "Tech User",
      customerId: 52,
      projectId: 101,
      severityId: 1,
      priority: "P2",
      ticketType: "Incident",
      createdAt: new Date(),
    };

    it("evaluates workflow capabilities from injected access gateway", async () => {
      const mockAccess: ITicketAccessGateway = {
        canPerform: jest.fn().mockResolvedValue(true),
        canPerformMany: jest.fn().mockResolvedValue([
          {
            "ticket.resolve": true,
            "ticket.close": true,
            "ticket.status.update": true,
            "ticket.worklog.create": true,
            "ticket.worklog.correct": true,
          },
        ]),
      };

      const capabilities = new SharePointTicketWorkflowCapabilities(mockAccess);
      const result = await capabilities.get(mockActor, mockTicket);

      expect(result.canResolve).toBe(true);
      expect(result.canClose).toBe(false); // InProgress cannot close until Resolved
      expect(result.canWork).toBe(true);
    });

    it("uses the existing ticket.status.update capability for OutOfScope correction", async () => {
      const mockAccess: ITicketAccessGateway = {
        canPerform: jest.fn().mockResolvedValue(true),
        canPerformMany: jest.fn().mockResolvedValue([
          { "ticket.status.update": true },
        ]),
      };
      const outOfScopeTicket: ITicketReadModel = {
        ...mockTicket,
        status: "New",
        customerId: undefined,
        projectId: undefined,
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
      };

      const capabilities = new SharePointTicketWorkflowCapabilities(mockAccess);
      const result = await capabilities.get(mockActor, outOfScopeTicket);

      expect(result.canCorrectScope).toBe(true);
      expect(mockAccess.canPerformMany).toHaveBeenCalledWith(
        mockActor,
        [outOfScopeTicket],
        expect.arrayContaining(["ticket.status.update"]),
      );
    });

    it.each(["Resolved", "Closed", "Cancelled"] as const)("hides scope correction for %s Tickets", async (status) => {
      const mockAccess: ITicketAccessGateway = {
        canPerform: jest.fn().mockResolvedValue(true),
        canPerformMany: jest.fn().mockResolvedValue([{ "ticket.status.update": true }]),
      };
      const capabilities = new SharePointTicketWorkflowCapabilities(mockAccess);
      const result = await capabilities.get(mockActor, {
        ...mockTicket, status, scopeResolutionState: "OutOfScope", scopeStatus: "OutOfScope",
      });
      expect(result.canCorrectScope).toBe(false);
    });

    it("keeps the standard triage and assignment workflow available for OutOfScope Tickets", async () => {
      const mockAccess: ITicketAccessGateway = {
        canPerform: jest.fn().mockResolvedValue(true),
        canPerformMany: jest.fn().mockResolvedValue([
          {
            "ticket.triage": true,
            "ticket.assign": true,
            "ticket.status.update": true,
          },
        ]),
      };
      const outOfScopeTicket: ITicketReadModel = {
        ...mockTicket,
        status: "Triage",
        assignedTeamId: undefined,
        primaryAssigneeId: undefined,
        customerId: undefined,
        projectId: undefined,
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
      };

      const capabilities = new SharePointTicketWorkflowCapabilities(mockAccess);
      const result = await capabilities.get(mockActor, outOfScopeTicket);

      expect(result.canTriage).toBe(true);
      expect(result.canAssign).toBe(true);
      expect(result.canWork).toBe(false);
    });

    it("returns all false capabilities when no access gateway is provided", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities();
      const result = await capabilities.get(mockActor, mockTicket);

      expect(result.canResolve).toBe(false);
      expect(result.canWork).toBe(false);
    });

    it("allows reopening cancelled Tickets when RBAC permits it", async () => {
      const mockAccess: ITicketAccessGateway = {
        canPerform: jest.fn().mockResolvedValue(true),
        canPerformMany: jest.fn().mockResolvedValue([{ "ticket.reopen": true }]),
      };
      const capabilities = new SharePointTicketWorkflowCapabilities(mockAccess);
      const result = await capabilities.get(mockActor, {
        ...mockTicket, status: "Cancelled", assignedTeamId: undefined, primaryAssigneeId: undefined,
      });
      expect(result.canReopen).toBe(true);
    });
  });
});
