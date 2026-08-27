import { SupportProjectMapper } from "@features/supportCatalog/helpers/SupportProjectMapper";

describe("SupportProjectMapper customer warning", () => {
  it("recalculates CustomerWarning from ServiceEndDate", () => {
    const result = SupportProjectMapper.mapProject({
      Id: 106,
      ProjectCode: "PRJ-WARNING",
      CustomerId: "Khách hàng A",
      ServiceEndDate: "2026-10-10T00:00:00.000Z",
      CustomerWarning: "Giá trị cũ",
    }, new Date(2026, 7, 26));

    expect(result.customerWarning).toBe("WARNING");
  });
});
