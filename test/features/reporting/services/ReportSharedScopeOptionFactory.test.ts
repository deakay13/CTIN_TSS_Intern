import { ReportSharedScopeOptionFactory } from "@features/reporting/services/ReportSharedScopeOptionFactory";
import type { IReportDataScopeGrant } from "@features/reporting/domain/models/ReportAuthorization";

describe("ReportSharedScopeOptionFactory", () => {
  let factory: ReportSharedScopeOptionFactory;
  let mockTokenCreate: jest.Mock;

  beforeEach(() => {
    mockTokenCreate = jest.fn().mockImplementation(async (grant) => `rep:v1:${grant.permissionSetCode}:${grant.scopeType}:mock-hash`);
    factory = new ReportSharedScopeOptionFactory({ create: mockTokenCreate } as any);
  });

  describe("9.1. All", () => {
    it("should format All scope correctly", async () => {
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "ADM_SYS_ADMIN", scopeType: "All", keys: [] },
      ];
      const options = await factory.createMany(grants);
      expect(options).toHaveLength(1);
      expect(options[0].text).toBe("Toàn hệ thống · Tập quyền ADM_SYS_ADMIN");
    });
  });

  describe("9.2. Region", () => {
    it("should format Region scope correctly", async () => {
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "ADM_SYS_ADMIN", scopeType: "Region", keys: ["North", "Central", "South"] },
      ];
      const options = await factory.createMany(grants);
      expect(options[0].text).toContain("Khu vực: Miền Bắc, Miền Nam, Miền Trung"); // Due to sorting localeCompare
    });
  });

  describe("9.3. Team", () => {
    it("should format Team scope correctly", async () => {
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "TKT_TEAM_LEAD", scopeType: "Team", keys: ["TEAM_NORTH_L1"] },
      ];
      const options = await factory.createMany(grants);
      expect(options[0].text).toBe("Đội HTKT: TEAM_NORTH_L1 · Tập quyền TKT_TEAM_LEAD");
    });
  });

  describe("9.4. Customer và Project", () => {
    it("should format Customer and Project prefixes correctly", async () => {
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "P1", scopeType: "Customer", keys: ["C1"] },
        { permissionSetCode: "P2", scopeType: "Project", keys: ["PRJ1"] },
      ];
      const options = await factory.createMany(grants);
      expect(options.some(o => o.text === "Khách hàng: C1 · Tập quyền P1")).toBe(true);
      expect(options.some(o => o.text === "Dự án: PRJ1 · Tập quyền P2")).toBe(true);
    });
  });

  describe("9.5. Dynamic scopes", () => {
    it("should format dynamic scopes correctly", async () => {
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "P1", scopeType: "Own", keys: [] },
        { permissionSetCode: "P2", scopeType: "Assigned", keys: [] },
        { permissionSetCode: "P3", scopeType: "Participating", keys: [] },
      ];
      const options = await factory.createMany(grants);
      expect(options.some(o => o.text === "Ticket do tôi tạo · Tập quyền P1")).toBe(true);
      expect(options.some(o => o.text === "Ticket được giao cho tôi · Tập quyền P2")).toBe(true);
      expect(options.some(o => o.text === "Ticket tôi tham gia · Tập quyền P3")).toBe(true);
    });
  });

  describe("9.6. Dedupe", () => {
    it("should dedupe grants that generate same token", async () => {
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "P1", scopeType: "Team", keys: ["T1"] },
        { permissionSetCode: "P1", scopeType: "Team", keys: ["T1"] },
      ];
      const options = await factory.createMany(grants);
      expect(options).toHaveLength(1);
    });
  });

  describe("9.7. Token không bị thay đổi", () => {
    it("should use the exact token returned by token factory", async () => {
      mockTokenCreate.mockResolvedValue("rep:v1:TKT_TEAM_LEAD:Team:fixed-hash");
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "TKT_TEAM_LEAD", scopeType: "Team", keys: ["T1"] },
      ];
      const options = await factory.createMany(grants);
      expect(options[0].key).toBe("rep:v1:TKT_TEAM_LEAD:Team:fixed-hash");
    });
  });

  describe("9.8. Không lộ token trong text", () => {
    it("should not leak token parts in text", async () => {
      mockTokenCreate.mockResolvedValue("rep:v1:TKT_TEAM_LEAD:Team:fixed-hash");
      const grants: IReportDataScopeGrant[] = [
        { permissionSetCode: "TKT_TEAM_LEAD", scopeType: "Team", keys: ["T1"] },
      ];
      const options = await factory.createMany(grants);
      expect(options[0].text).not.toContain("rep:v1:");
      expect(options[0].text).not.toContain("fixed-hash");
    });
  });
});
