import { SupportProjectMapper } from "../../../../src/features/supportCatalog/helpers/SupportProjectMapper";

describe("SupportProjectMapper - Unit Tests", () => {
  describe("mapProject", () => {
    it("maps raw SharePoint item with object lookup fields correctly", () => {
      const mockItem = {
        Id: 101,
        ProjectCode: "PRJ-2026-001",
        ProjectName: "Dự án Nâng cấp Hệ thống VNPT",
        CustomerId: { Title: "Tập đoàn VNPT" },
        Region: "Miền Bắc",
        ServiceStartDate: "2026-01-01T00:00:00Z",
        ServiceEndDate: "2026-12-31T23:59:59Z",
        SlaDefinitionId: { Id: 5, SlaCode: "SLA-GOLD", Title: "SLA Vàng - 4h Response" },
        Status: "Active",
        IsActive: true,
        "@odata.etag": 'W/"7"',
      };

      const result = SupportProjectMapper.mapProject(mockItem);

      expect(result.id).toBe(101);
      expect(result.code).toBe("PRJ-2026-001");
      expect(result.projectName).toBe("Dự án Nâng cấp Hệ thống VNPT");
      expect(result.customerName).toBe("Tập đoàn VNPT");
      expect(result.owningRegion).toBe("North");
      expect(result.slaDefinitionId).toBe(5);
      expect(result.slaDefinitionLabel).toBe("SLA-GOLD");
      expect(result.isActive).toBe(true);
      expect(result.status).toBe("Active");
      expect(result.administrativeIsActive).toBe(true);
      expect(result.etag).toBe('W/"7"');
    });

    it("keeps explicit inactive state even when the service window is current", () => {
      const result = SupportProjectMapper.mapProject({
        Id: 106,
        ProjectCode: "PRJ-INACTIVE",
        ProjectName: "Inactive project",
        CustomerId: { Id: 1, CustomerName: "Khách hàng A" },
        ServiceStartDate: "2020-01-01T00:00:00.000Z",
        ServiceEndDate: "2099-12-31T00:00:00.000Z",
        IsActive: false,
      });

      expect(result.administrativeIsActive).toBe(false);
      expect(result.isActive).toBe(false);
      expect(result.status).toBe("Inactive");
    });

    it("keeps numerical SLA IDs when the expanded lookup is unavailable", () => {
      const mockItem = {
        Id: 102,
        ProjectCode: "PRJ-2026-002",
        ProjectName: "Dự án Hạ tầng Viettel",
        CustomerId: "Viettel Telecom",
        Region: "Miền Nam",
        SlaDefinitionIdId: 5,
        Status: "Active",
      };

      const result = SupportProjectMapper.mapProject(mockItem);

      expect(result.customerName).toBe("Viettel Telecom");
      expect(result.owningRegion).toBe("South");
      expect(result.slaDefinitionId).toBe(5);
      expect(result.slaDefinitionLabel).toBeUndefined();
    });

    it("maps the first item from a SharePoint LookupMulti DeviceId value", () => {
      const result = SupportProjectMapper.mapProject({
        Id: 105,
        ProjectCode: "PRJ-MULTI",
        ProjectName: "Multi device project",
        CustomerIdId: 9,
        DeviceId: [{
          Id: 21,
          DeviceName: "Asset 21",
          PartNumber: "PN-21",
          SerialNumberNormalized: "SN-21",
        }, {
          Id: 22,
          DeviceName: "Asset 22",
        }],
      });

      expect(result.deviceId).toBe(21);
      expect(result.deviceName).toBe("Asset 21; Asset 22");
      expect(result.deviceIds).toEqual([21, 22]);
      expect(result.fullDevices).toEqual([
        { id: 21, name: "Asset 21" },
        { id: 22, name: "Asset 22" },
      ]);
      expect(result.devicePartNumber).toBe("PN-21");
      expect(result.deviceSerialNumber).toBe("SN-21");
    });

    it("maps every PO from a SharePoint LookupMulti value while keeping the first PO for compatibility", () => {
      const result = SupportProjectMapper.mapProject({
        Id: 107,
        ProjectCode: "PRJ-PO-MULTI",
        CustomerIdId: 9,
        POIdId: { results: [31, 32] },
        POId: { results: [
          { Id: 31, POCode: "PO-31" },
          { Id: 32, POCode: "PO-32" },
        ] },
      });

      expect(result.poId).toBe(31);
      expect(result.poIds).toEqual([31, 32]);
      expect(result.poCode).toBe("PO-31; PO-32");
      expect(result.poCodes).toEqual(["PO-31", "PO-32"]);
    });

    it("keeps an expanded single PO lookup compatible with the multi-PO model", () => {
      const result = SupportProjectMapper.mapProject({
        Id: 108,
        ProjectCode: "PRJ-PO-SINGLE",
        CustomerIdId: 9,
        POIdId: 33,
        POId: { Id: 33, POCode: "PO-33" },
      });

      expect(result.poId).toBe(33);
      expect(result.poIds).toEqual([33]);
      expect(result.poCode).toBe("PO-33");
      expect(result.poCodes).toEqual(["PO-33"]);
    });

    it("computes Expired status if ServiceEndDate is in the past", () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 10);

      const mockItem = {
        Id: 103,
        ProjectCode: "PRJ-EXPIRED",
        CustomerId: "Khách hàng Cũ",
        ServiceEndDate: pastDate.toISOString(),
        SlaDefinitionId: { Title: "SLA Tiêu chuẩn" },
        SupportTeamId: { Title: "Team Standard" },
      };

      const result = SupportProjectMapper.mapProject(mockItem);
      expect(result.status).toBe("Expired");
      expect(result.isActive).toBe(false);
    });

    it("computes Draft status if mandatory lookup details are missing", () => {
      const mockItem = {
        Id: 104,
        ProjectCode: "PRJ-DRAFT",
        CustomerIdId: 99, // results in "Khách hàng #99"
      };

      const result = SupportProjectMapper.mapProject(mockItem);
      expect(result.status).toBe("Draft");
      expect(result.isActive).toBe(false);
      expect(result.poIds).toEqual([]);
      expect(result.poCodes).toEqual([]);
      expect(result.poCode).toBe("");
      expect(result.poId).toBeUndefined();
    });
  });

  describe("getSupportRegion", () => {
    it("parses various regional text formats into SupportRegion enum", () => {
      expect(SupportProjectMapper.getSupportRegion("Toàn quốc")).toBe("All");
      expect(SupportProjectMapper.getSupportRegion("Bắc")).toBe("North");
      expect(SupportProjectMapper.getSupportRegion("Hà Nội")).toBe("North");
      expect(SupportProjectMapper.getSupportRegion("Trung")).toBe("Central");
      expect(SupportProjectMapper.getSupportRegion("Đà Nẵng")).toBe("Central");
      expect(SupportProjectMapper.getSupportRegion("Nam")).toBe("South");
      expect(SupportProjectMapper.getSupportRegion("HCM")).toBe("South");
    });
  });

  describe("formatRegionForSharePoint", () => {
    it("formats SupportRegion enum values into SharePoint lookup display titles", () => {
      expect(SupportProjectMapper.formatRegionForSharePoint("All")).toBe("Toàn quốc");
      expect(SupportProjectMapper.formatRegionForSharePoint("North")).toBe("Miền Bắc");
      expect(SupportProjectMapper.formatRegionForSharePoint("Central")).toBe("Miền Trung");
      expect(SupportProjectMapper.formatRegionForSharePoint("South")).toBe("Miền Nam");
    });
  });
});
