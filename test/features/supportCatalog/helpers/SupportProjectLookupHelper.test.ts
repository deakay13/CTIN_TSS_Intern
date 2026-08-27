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

    it("does not assign an unrelated customer when no exact match is found", async () => {
      mockRepo.getAllItems.mockResolvedValue([
        { Id: 99, CustomerCode: "DEFAULT", CustomerName: "Khách hàng Mặc định" },
      ]);

      const result = await SupportProjectLookupHelper.resolveCustomerId(mockRepo, "UnknownCustomer");
      expect(result).toBeUndefined();
    });
  });
});
