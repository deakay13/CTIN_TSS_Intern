import { AssetRmaMapper } from "@features/assets/helpers/AssetRmaMapper";

describe("AssetRmaMapper", () => {
  it("writes SharePoint lookup fields through numeric Id payload properties", () => {
    const receivedAt = new Date("2026-08-20T00:00:00.000Z");

    const payload = AssetRmaMapper.toListItem({
      assetId: 11,
      ticketId: "22",
      owner: "33",
      replacementSerialNumber: "SERIAL-NEW",
      replacementAt: new Date("2026-08-19T00:00:00.000Z"),
      receivedAt,
    });

    expect(payload).toMatchObject({
      OldDeviceIdId: 11,
      TicketIdId: 22,
      OwnerId: 33,
      ReceiveDate: receivedAt.toISOString(),
    });
    expect(payload).not.toHaveProperty("TicketId");
    expect(payload).not.toHaveProperty("Owner");
  });

  it("rejects a non-numeric lookup value before sending it to SharePoint", () => {
    expect(() => AssetRmaMapper.toListItem({ owner: "not-an-id" })).toThrow(
      "Owner",
    );
  });

  it("reads expanded lookup labels and falls back to lookup Id payload fields", () => {
    const record = AssetRmaMapper.mapCase({
      Id: 1,
      TicketIdId: 22,
      OldDeviceId: { Id: 11, DeviceCode: "TB-011" },
      Owner: { Id: 33, FullName: "Nguyễn Văn A" },
      RMACreatedDate: "2026-08-20T00:00:00.000Z",
    });

    expect(record).toMatchObject({
      ticketId: 22,
      assetId: 11,
      assetCode: "TB-011",
      owner: "Nguyễn Văn A",
    });
  });
});
