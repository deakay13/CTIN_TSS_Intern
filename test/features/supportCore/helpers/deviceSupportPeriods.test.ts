import { readDeviceSupportPeriods, latestDeviceSupportPeriod } from "@features/supportCore/helpers/deviceSupportPeriods";

describe("device support relation reader", () => {
  it("reads active periods by bounded device batches and project, without reading the device master", async () => {
    const getAllItems = jest.fn().mockResolvedValue([
      { Id: 1, DeviceId: { Id: 7 }, SupportEndAt: "2027-01-01", IsActive: true },
      { Id: 2, DeviceId: { Id: 7 }, SupportEndAt: "2030-01-01", IsActive: false },
    ]);
    const result = await readDeviceSupportPeriods({ getAllItems } as any, [7, 7], 10);
    expect(result.map(row => row.Id)).toEqual([1]);
    expect(getAllItems).toHaveBeenCalledWith("TSS_ProjectPODevices", expect.objectContaining({
      filter: "ProjectIdId eq 10 and (DeviceIdId eq 7)",
      top: 500,
      expand: ["ProjectId", "ProjectPOId", "DeviceId"],
    }));
    expect(latestDeviceSupportPeriod(result)?.SupportEndAt).toBe("2027-01-01");
  });

  it("does not invent dates for missing relations and surfaces relation read errors", async () => {
    expect(latestDeviceSupportPeriod([])).toBeUndefined();
    const repo = { getAllItems: jest.fn().mockRejectedValue(new Error("Access denied")) };
    await expect(readDeviceSupportPeriods(repo as any, [7])).rejects.toThrow("Access denied");
    await expect(readDeviceSupportPeriods(repo as any, [7], 0)).rejects.toThrow("Dự án không hợp lệ");
  });

  it("chunks more than 40 selected devices", async () => {
    const repo = { getAllItems: jest.fn().mockResolvedValue([]) };
    await readDeviceSupportPeriods(repo as any, Array.from({ length: 41 }, (_, index) => index + 1));
    expect(repo.getAllItems).toHaveBeenCalledTimes(2);
    expect(repo.getAllItems.mock.calls[1][1].filter).toBe("(DeviceIdId eq 41)");
  });
});
