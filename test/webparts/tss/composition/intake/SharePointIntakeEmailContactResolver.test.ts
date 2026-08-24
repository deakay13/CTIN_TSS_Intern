import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { SharePointIntakeEmailContactResolver } from
  "../../../../../src/webparts/tss/composition/intake/SharePointIntakeEmailContactResolver";

describe("SharePointIntakeEmailContactResolver", () => {
  it("uses the TSS full name and phone for the acknowledgement contact", async () => {
    const resolver = new SharePointIntakeEmailContactResolver({} as WebPartContext);
    const getItems = jest.spyOn(resolver, "getItems").mockResolvedValue({
      items: [{
        Title: "Tên cũ",
        FullName: "Nguyễn Văn Kỹ Sư",
        Phone: "0901000000",
        Email: "agent@ctin.vn",
      }],
    } as never);

    await expect(resolver.resolve({
      email: " AGENT@ctin.vn ",
      fallbackName: "Tên dự phòng",
    })).resolves.toEqual({
      name: "Nguyễn Văn Kỹ Sư",
      phone: "0901000000",
      found: true,
    });
    expect(getItems).toHaveBeenCalledWith("TSS_Employees", {
      select: ["Title", "FullName", "Email", "Phone"],
      filter: "Email eq 'agent@ctin.vn'",
      top: 2,
    }, undefined);
  });

  it("keeps the supplied name when TSS has no matching email", async () => {
    const resolver = new SharePointIntakeEmailContactResolver({} as WebPartContext);
    jest.spyOn(resolver, "getItems").mockResolvedValue({ items: [] } as never);

    await expect(resolver.resolve({
      email: "agent@ctin.vn",
      fallbackName: "Tên dự phòng",
    })).resolves.toEqual({ name: "Tên dự phòng", found: false });
  });
});
