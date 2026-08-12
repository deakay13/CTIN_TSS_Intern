import { SupportProjectLookupHelper } from "../../../../src/features/supportCatalog/helpers/SupportProjectLookupHelper";

describe("SupportProjectLookupHelper - Unit Tests", () => {
  let mockRepo: any;

  beforeEach(() => {
    mockRepo = {
      getAllItems: jest.fn(),
    };
  });

  describe("resolveCustomerId", () => {
    it("returns numeric ID directly if string is a valid positive number", async () => {
      const result = await SupportProjectLookupHelper.resolveCustomerId(mockRepo, "15");
      expect(result).toBe(15);
      expect(mockRepo.getAllItems).not.toHaveBeenCalled();
    });

    it("resolves customer ID by exact code/name match", async () => {
      mockRepo.getAllItems.mockResolvedValue([
        { Id: 101, CustomerCode: "CUST-VNPT", CustomerName: "Tập đoàn VNPT", Title: "VNPT" },
        { Id: 102, CustomerCode: "CUST-VT", CustomerName: "Tập đoàn Viettel", Title: "Viettel" },
      ]);

      const result = await SupportProjectLookupHelper.resolveCustomerId(mockRepo, "Tập đoàn VNPT");
      expect(result).toBe(101);
    });

    it("falls back to first customer in list if no match found", async () => {
      mockRepo.getAllItems.mockResolvedValue([
        { Id: 99, CustomerCode: "DEFAULT", CustomerName: "Khách hàng Mặc định" },
      ]);

      const result = await SupportProjectLookupHelper.resolveCustomerId(mockRepo, "UnknownCustomer");
      expect(result).toBe(99);
    });
  });

  describe("resolveSlaId", () => {
    it("resolves SLA ID by SLA Code or Title", async () => {
      mockRepo.getAllItems.mockResolvedValue([
        { Id: 201, SlaCode: "SLA-GOLD", Title: "SLA Vàng 4h" },
      ]);

      const result = await SupportProjectLookupHelper.resolveSlaId(mockRepo, "SLA-GOLD");
      expect(result).toBe(201);
    });
  });

  describe("resolveTeamId", () => {
    it("resolves Support Team ID by Team Name or Code", async () => {
      mockRepo.getAllItems.mockResolvedValue([
        { Id: 301, TeamCode: "NOC-MB", TeamName: "Đội NOC Miền Bắc" },
      ]);

      const result = await SupportProjectLookupHelper.resolveTeamId(mockRepo, "NOC-MB");
      expect(result).toBe(301);
    });
  });
});
