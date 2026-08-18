import { SupportProjectMapper } from "../../../../src/features/supportCatalog/helpers/SupportProjectMapper";

describe("SupportProjectMapper - Unit Tests", () => {
  describe("mapProject", () => {
    it("maps raw SharePoint item with object lookup fields correctly", () => {
      const mockItem = {
        Id: 101,
        ProjectCode: "PRJ-2026-001",
        ProjectName: "Dự án Nâng cấp Hệ thống VNPT",
        CustomerId: { Title: "Tập đoàn VNPT" },
        Region: "Bắc",
        ServiceStartDate: "2026-01-01T00:00:00Z",
        ServiceEndDate: "2026-12-31T23:59:59Z",
        SlaDefinitionId: { Title: "SLA Vàng - 4h Response" },
        SupportTeamId: { TeamName: "Đội Vận hành Miền Bắc" },
        Status: "Active",
      };

      const result = SupportProjectMapper.mapProject(mockItem);

      expect(result.id).toBe(101);
      expect(result.code).toBe("PRJ-2026-001");
      expect(result.projectName).toBe("Dự án Nâng cấp Hệ thống VNPT");
      expect(result.customerName).toBe("Tập đoàn VNPT");
      expect(result.owningRegion).toBe("North");
      expect(result.slaPolicy).toBe("SLA Vàng - 4h Response");
      expect(result.supportTeam).toBe("Đội Vận hành Miền Bắc");
      expect(result.isActive).toBe(true);
      expect(result.status).toBe("Active");
    });

    it("handles dictionary fallback for numerical SLA and Team IDs", () => {
      const mockItem = {
        Id: 102,
        ProjectCode: "PRJ-2026-002",
        ProjectName: "Dự án Hạ tầng Viettel",
        CustomerId: "Viettel Telecom",
        Region: "Nam",
        SlaDefinitionIdId: 5,
        SupportTeamIdId: 12,
        Status: "Active",
      };

      const slaDict = { "5": "SLA Bạch Kim" };
      const teamDict = { "12": "NOC Miền Nam" };

      const result = SupportProjectMapper.mapProject(mockItem, slaDict, teamDict);

      expect(result.customerName).toBe("Viettel Telecom");
      expect(result.owningRegion).toBe("South");
      expect(result.slaPolicy).toBe("SLA Bạch Kim");
      expect(result.supportTeam).toBe("NOC Miền Nam");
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
      expect(result.deviceName).toBe("Asset 21");
      expect(result.devicePartNumber).toBe("PN-21");
      expect(result.deviceSerialNumber).toBe("SN-21");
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
      expect(SupportProjectMapper.formatRegionForSharePoint("All")).toBe("Toàn Quốc");
      expect(SupportProjectMapper.formatRegionForSharePoint("North")).toBe("Bắc");
      expect(SupportProjectMapper.formatRegionForSharePoint("Central")).toBe("Trung");
      expect(SupportProjectMapper.formatRegionForSharePoint("South")).toBe("Nam");
    });
  });
});
