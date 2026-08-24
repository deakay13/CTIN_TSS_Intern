/**
 * @jest-environment node
 */
import DeviceLookupRepository from "@features/supportCatalog/repositories/DeviceLookupRepository";

describe("DeviceLookupRepository.searchDeviceOptions", () => {
  it("uses separate indexed prefix queries when searching devices", async () => {
    const repository = Object.create(DeviceLookupRepository.prototype) as DeviceLookupRepository;
    const getItems = jest.fn().mockResolvedValue({ items: [] });
    (repository as any).getItems = getItems;

    await expect(repository.searchDeviceOptions("bia")).resolves.toEqual({
      options: [],
      nextLink: undefined,
    });

    expect(getItems).toHaveBeenCalledTimes(3);
    expect(getItems.mock.calls.map(([, query]) => query.filter)).toEqual([
      "startswith(DeviceCode,'bia')",
      "startswith(DeviceName,'bia')",
      "startswith(SerialNumberNormalized,'bia')",
    ]);
    getItems.mock.calls.forEach(([, query]) => {
      expect(query).toEqual(expect.objectContaining({
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
        top: 50,
        orderBy: [{ field: "DeviceCode", ascending: true }],
      }));
    });
  });
});
