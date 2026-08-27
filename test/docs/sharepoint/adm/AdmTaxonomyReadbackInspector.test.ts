// eslint-disable-next-line @typescript-eslint/no-var-requires
const inspector = require("../../../../.docs/knowledge/sharepoint/ADM/taxonomy/inspect-adm-domain-specialization-readback.js");

export {};

const jsonResponse = (value: unknown) => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(value),
});

const fields = (fieldName: string, typeAsString: string) => [{
  InternalName: fieldName,
  Title: fieldName,
  TypeAsString: typeAsString,
  Required: true,
  Indexed: true,
  EnforceUniqueValues: false,
}];

describe("ADM taxonomy read-back inspector", () => {
  test("reads schema and lookup item values with GET requests only", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      const title = /getbytitle\('([^']+)'\)/i.exec(url)?.[1];
      if (!title) throw new Error(`Unexpected URL: ${url}`);
      if (url.includes("/fields?")) {
        if (title === "TSS_Domains") return jsonResponse({ value: fields("DomainCode", "Text") });
        if (title === "TSS_Specializations") return jsonResponse({ value: fields("DomainId", "Lookup") });
        return jsonResponse({ value: fields("SpecializationId", "Lookup") });
      }
      if (url.includes("/items?")) {
        if (title === "TSS_Domains") return jsonResponse({ value: [{ Id: 1, Title: "Hạ tầng Hệ thống", DomainCode: "SYS", EnglishName: "System Infrastructure", SortOrder: 1, IsActive: true }] });
        if (title === "TSS_Specializations") return jsonResponse({ value: [{ Id: 2, Title: "Máy chủ & Hệ điều hành", SpecializationCode: "SYS-SRV-OS", DomainId: { Id: 1 }, SortOrder: 1, IsActive: true }] });
        return jsonResponse({ value: [{ Id: 3, Title: "Linux", TechnologyCode: "SYS-SRV-OS-LINUX", SpecializationId: 2, SortOrder: 1, IsActive: true }] });
      }
      return jsonResponse({ Id: `${title}-id`, Title: title, BaseTemplate: 100, ItemCount: 1 });
    });

    const result = await inspector.inspectAdmDomainSpecializationReadback({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
      consoleImpl: { log: jest.fn(), table: jest.fn() },
    });

    expect(result.lists.TSS_Specializations.items[0]).toMatchObject({ domainId: 1, domainLookup: { Id: 1 } });
    expect(result.lists.TSS_Technologies.items[0]).toMatchObject({ specializationId: 2, specializationLookup: 2 });
    const calls = fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls).toHaveLength(9);
    expect(calls.every(([, init]) => init.method === "GET")).toBe(true);
    expect(calls.some(([url]) => url.includes("DomainId/Id") && url.includes("$expand=DomainId"))).toBe(true);
    expect(calls.some(([url]) => url.includes("SpecializationId/Id") && url.includes("$expand=SpecializationId"))).toBe(true);
  });
});
