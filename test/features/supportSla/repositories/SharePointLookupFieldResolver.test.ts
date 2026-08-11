import { resolveSharePointLookupInternalName } from "@features/supportSla/repositories/SharePointLookupFieldResolver";

describe("SharePointLookupFieldResolver", () => {
  it("uses the actual internal name of a renamed lookup field", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          value: [{
            InternalName: "Calendar_x0020_Id",
            Title: "CalendarId",
            TypeAsString: "Lookup",
            LookupList: "{ABC-123}",
            Hidden: false,
          }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ Id: "{abc-123}" }),
      });
    const context = {
      pageContext: { web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" } },
      spHttpClient: { get },
    } as any;

    await expect(resolveSharePointLookupInternalName({
      context,
      sourceListTitle: "TSS_BusinessCalendarPeriods",
      targetListTitle: "TSS_BusinessCalendars",
      configuredInternalName: "CalendarId",
      displayNames: ["CalendarId"],
    })).resolves.toBe("Calendar_x0020_Id");
  });
});
