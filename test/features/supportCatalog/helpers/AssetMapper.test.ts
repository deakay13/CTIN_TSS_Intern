import { AssetMapper } from "../../../../src/features/supportCatalog/helpers/AssetMapper";

describe("AssetMapper - Unit Tests", () => {
  describe("mapAsset", () => {
    it("maps raw SharePoint asset item with lookup objects correctly", () => {
      const mockItem = {
        Id: 201,
        DeviceCode: "AST-2026-001",
        DeviceName: "Cisco Catalyst Switch 9300",
        DeviceType: "Switch",
        TechnologyGroup: "Network Infrastructure",
        ProjectId: { Id: 10, ProjectName: "Dự án Nâng cấp Hệ thống VNPT" },
        CustomerId: { Title: "VNPT Hà Nội" },
        VendorId: { Id: 3, VendorName: "Cisco Systems" },
        SerialNumberNormalized: "SN-CS-9300-X123",
        PartNumber: "C9300-48P-A",
        InstallationLocation: "Data Center Tầng 3",
        relationSupportStartAt: "2026-01-01T00:00:00Z",
        relationSupportEndAt: "2028-12-31T23:59:59Z",
        Status: "Operating",
      };

      const result = AssetMapper.mapAsset(mockItem);

      expect(result.id).toBe(201);
      expect(result.assetCode).toBe("AST-2026-001");
      expect(result.assetName).toBe("Cisco Catalyst Switch 9300");
      expect(result.assetType).toBe("Switch");
      expect(result.techGroup).toBe("Network Infrastructure");
      expect(result.supportProjectId).toBe(10);
      expect(result.projectName).toBe("Dự án Nâng cấp Hệ thống VNPT");
      expect(result.customerName).toBe("VNPT Hà Nội");
      expect(result.vendorName).toBe("Cisco Systems");
      expect(result.vendorId).toBe(3);
      expect(result.serialNumber).toBe("SN-CS-9300-X123");
      expect(result.partNumber).toBe("C9300-48P-A");
      expect(result.installationLocation).toBe("Data Center Tầng 3");
      expect(result.status).toBe("Operating");
      expect(result.warrantyStartAt).toBeDefined();
      expect(result.warrantyEndAt).toBeDefined();
    });

    it("ignores dates stored on the device master", () => {
      const mapped = AssetMapper.mapAsset({ Id: 1, DeviceCode: "D1", Status: "Operating", SupportStartAt: "2020-01-01", SupportEndAt: "2099-01-01" });
      expect(mapped.warrantyStartAt).toBeUndefined();
      expect(mapped.warrantyEndAt).toBeUndefined();
    });

    it("handles string fallback for vendor name and part number", () => {
      const mockItem = {
        Id: 202,
        DeviceCode: "AST-GENERIC",
        Vendor_x0020_Name: "Juniper Networks",
        Status: "Replaced",
      };

      const result = AssetMapper.mapAsset(mockItem);

      expect(result.id).toBe(202);
      expect(result.vendorName).toBe("Juniper Networks");
      expect(result.partNumber).toBe("PN-GENERIC");
      expect(result.status).toBe("Retired");
    });

    it("rejects invalid status values instead of silently changing them", () => {
      const mockItem = {
        Id: 203,
        DeviceCode: "AST-UNKNOWN-STATUS",
        Status: "InvalidStatusValue",
      };

      expect(() => AssetMapper.mapAsset(mockItem)).toThrow("Trạng thái thiết bị #203 không hợp lệ");
    });

    it("normalizes legacy Vietnamese SharePoint status values", () => {
      expect(AssetMapper.mapAsset({ Id: 204, DeviceCode: "AST-VI-1", Status: "Đang hoạt động" }).status).toBe("Operating");
      expect(AssetMapper.mapAsset({ Id: 205, DeviceCode: "AST-VI-2", Status: "Đã thay thế" }).status).toBe("Retired");
      expect(AssetMapper.mapAsset({ Id: 208, DeviceCode: "AST-VI-5", Status: "Thay thế" }).status).toBe("Retired");
      expect(AssetMapper.mapAsset({ Id: 206, DeviceCode: "AST-VI-3", Status: "Đã trả lại" }).status).toBe("Returned");
      expect(AssetMapper.mapAsset({ Id: 207, DeviceCode: "AST-VI-4", Status: "Ngưng sử dụng" }).status).toBe("Retired");
    });
  });
});
