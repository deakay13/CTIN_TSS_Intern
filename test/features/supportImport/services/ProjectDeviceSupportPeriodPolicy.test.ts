import { projectDeviceSupportPeriodKey as key } from "../../../../src/features/supportImport/services/ProjectDeviceSupportPeriodPolicy";

describe("ProjectDeviceSupportPeriodPolicy", () => {
  const base = { projectId: 1, deviceId: 2 };
  it("keeps PO identity stable when dates change", () => {
    expect(key({ ...base, projectPoId: 3, supportStartAt: "2022-01-01" })).toBe("3|2");
    expect(key({ ...base, projectPoId: 3, supportStartAt: "2023-01-01" })).toBe("3|2");
  });
  it("preserves separate incomplete historical periods", () => {
    expect(key({ ...base, supportStartAt: "2022-01-01" })).toBe("legacy|1|2|2022-01-01|none");
    expect(key({ ...base, supportEndAt: "2023-01-01" })).toBe("legacy|1|2|none|2023-01-01");
    expect(key(base)).toBe("legacy|1|2|none|none");
  });
  it("normalizes Vietnam midnight and distinguishes projects and periods", () => {
    expect(key({ ...base, supportStartAt: "2022-01-01" }))
      .toBe(key({ ...base, supportStartAt: "2021-12-31T17:00:00Z" }));
    expect(key({ ...base, projectId: 4 })).not.toBe(key(base));
    expect(key({ ...base, supportStartAt: "2023-01-01" })).not.toBe(key(base));
  });
  it.each(["2023-02-29", "not-a-date", "2022-13-01"])("rejects invalid date %s", supportStartAt => {
    expect(() => key({ ...base, supportStartAt })).toThrow("Ngày hỗ trợ không hợp lệ");
  });
  it("rejects reversed dates and invalid IDs", () => {
    expect(() => key({ ...base, supportStartAt: "2023-01-01", supportEndAt: "2022-01-01" })).toThrow();
    expect(() => key({ ...base, projectPoId: 0 })).toThrow();
    expect(() => key({ ...base, deviceId: NaN })).toThrow();
  });
});
