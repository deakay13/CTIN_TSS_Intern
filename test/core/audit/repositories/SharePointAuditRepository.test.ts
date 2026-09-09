import { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";
import { SharePointAuditRepository } from "../../../../src/core/audit/repositories/sharepoint/SharePointAuditRepository";
import { fetchWithRetryAndTimeout } from "../../../../src/core/helper/httpHelper";


jest.mock("../../../../src/core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

jest.mock("@config/EnvConfig", () => ({
  ENV_TSS_TARGET_SITE_URL: "https://mock.url/sites/tss",
  ENV_TSS_EMPLOYEES_LIST_TITLE: "TSS_Employees's", // Contains apostrophe to test escaping
}), { virtual: true });

const mockFetch = fetchWithRetryAndTimeout as jest.Mock;

describe("SharePointAuditRepository", () => {
  let mockSpHttpClient: SPHttpClient;
  let mockContext: WebPartContext;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSpHttpClient = {} as SPHttpClient;
    mockContext = {
      spHttpClient: mockSpHttpClient,
      pageContext: {
        web: {
          absoluteUrl: "https://mock.url/sites/tss",
        },
      },
    } as unknown as WebPartContext;
  });

  function createMockResponse(status: number, jsonBody: any = null, textBody: string = ""): any {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: jest.fn().mockResolvedValue(jsonBody),
      text: jest.fn().mockResolvedValue(textBody),
    };
  }

  describe("Constructor forms", () => {
    it("should construct using WebPartContext", () => {
      const repo = new SharePointAuditRepository(mockContext);
      expect(repo).toBeDefined();
    });

    it("should construct using SPHttpClient and url", () => {
      const repo = new SharePointAuditRepository(mockSpHttpClient, "https://custom.url");
      expect(repo).toBeDefined();
    });
  });

  describe("getVersions and Actor Name Enrichment", () => {
    it("resolves accented names and deduplicates normalized actor emails", async () => {
      const actor = " O'HARA@ctin.vn ";
      mockFetch.mockResolvedValueOnce(createMockResponse(200, { value: [
        { VersionLabel: "2.0", Editor: { Title: "Nguyen Van Minh", EMail: actor }, Title: "New" },
        { VersionLabel: "1.0", Editor: { Title: "Nguyen Van Minh", EMail: actor.trim().toLowerCase() }, Title: "Old" },
      ] })).mockResolvedValueOnce(createMockResponse(200, { value: [
        { Email: actor, Title: "Nguyễn Văn Minh", FullName: "Other name" },
      ] }));
      const result = await new SharePointAuditRepository(mockSpHttpClient, "https://custom.url/sites/tss").getVersions("TestList", 10);
      expect(result.map(v => v.createdByName)).toEqual(["Nguyễn Văn Minh", "Nguyễn Văn Minh"]);
      expect(result[0].createdByEmail).toBe(actor);
      expect(result.map(v => v.fields.Title)).toEqual(["New", "Old"]);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      const lookup = mockFetch.mock.calls[1];
      expect(lookup[0]).toBe(mockSpHttpClient);
      expect(lookup[1]).toContain("https://custom.url/sites/tss/_api/");
      expect(decodeURIComponent(lookup[1])).toContain("(Email eq 'o''hara@ctin.vn' or EmployeeKey eq 'o''hara@ctin.vn')");
      expect(lookup[2]).toBe("GET");
    });

    it.each([403, "network"])("preserves history when employee lookup fails: %s", async failure => {
      mockFetch.mockResolvedValueOnce(createMockResponse(200, { value: [
        { VersionLabel: "1.0", Editor: { Title: "Original", EMail: "user@ctin.vn" } },
      ] }));
      if (failure === "network") mockFetch.mockRejectedValueOnce(new Error("Offline"));
      else mockFetch.mockResolvedValueOnce(createMockResponse(failure as number));
      const result = await new SharePointAuditRepository(mockContext).getVersions("TestList", 10);
      expect(result[0].createdByName).toBe("Original");
    });

    it.each([403, "network"])("still rejects version-fetch failures: %s", async failure => {
      if (failure === "network") mockFetch.mockRejectedValueOnce(new Error("Offline"));
      else mockFetch.mockResolvedValueOnce(createMockResponse(failure as number));
      await expect(new SharePointAuditRepository(mockContext).getVersions("TestList", 10)).rejects.toThrow();
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("does not query employees for a successful empty history", async () => {
      mockFetch.mockResolvedValueOnce(createMockResponse(200, { value: [] }));
      expect(await new SharePointAuditRepository(mockContext).getVersions("TestList", 10)).toEqual([]);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
    const listName = "TestList";
    const itemId = 10;
    const versionEndpointPattern = /items\(10\)\/versions/;
    const employeeEndpointPattern = /getByTitle\('TSS_Employees''s'\)\/items/;

    it("should fetch versions and preserve order/fields even if no actor emails", async () => {
      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(200, {
            value: [
              { VersionLabel: "2.0", Editor: { LookupValue: "System", EMail: "" }, Created: "2026-01-02T00:00:00Z", FieldValuesAsText: { Title: "New" } },
              { VersionLabel: "1.0", Editor: { LookupValue: "System", EMail: null }, Created: "2026-01-01T00:00:00Z", FieldValuesAsText: { Title: "Old" } },
            ]
          });
        }
        return createMockResponse(404);
      });

      const repo = new SharePointAuditRepository(mockContext);
      const versions = await repo.getVersions(listName, itemId);

      expect(versions).toHaveLength(2);
      expect(versions[0].versionLabel).toBe("2.0");
      expect(versions[0].createdByName).toBe("System");
      expect(versions[0].createdByEmail).toBe("");
      expect(versions[0].fields.Title).toBe("New");
      expect(versions[0].created.toISOString()).toBe("2026-01-02T00:00:00.000Z");

      expect(versions[1].versionLabel).toBe("1.0");
      expect(versions[1].createdByName).toBe("System");
      expect(versions[1].fields.Title).toBe("Old");

      const employeeCalls = mockFetch.mock.calls.filter(c => employeeEndpointPattern.test(c[1]));
      expect(employeeCalls.length).toBe(0); // empty-history no lookup
    });

    it("should handle empty-history (404) gracefully with no lookups", async () => {
      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(404);
        }
        return createMockResponse(404);
      });

      const repo = new SharePointAuditRepository(mockContext);
      const versions = await repo.getVersions(listName, itemId);

      expect(versions).toHaveLength(0);
      const employeeCalls = mockFetch.mock.calls.filter(c => employeeEndpointPattern.test(c[1]));
      expect(employeeCalls.length).toBe(0);
    });

    it("should enforce Email precedence over conflicting EmployeeKey, and Title over FullName", async () => {
      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(200, {
            value: [
              // Conflict case: matches Email in Record B, EmployeeKey in Record A
              { VersionLabel: "5.0", Editor: { LookupValue: "Conflict Orig", EMail: "conflict@ctin.vn" } },
              // Title vs FullName cases
              { VersionLabel: "4.0", Editor: { LookupValue: "No Title Orig", EMail: "blank_title@ctin.vn" } },
              { VersionLabel: "3.0", Editor: { LookupValue: "Blank Both Orig", EMail: "blank_both@ctin.vn" } },
            ]
          });
        }
        if (employeeEndpointPattern.test(url)) {
          return createMockResponse(200, {
            value: [
              { Email: "other@ctin.vn", EmployeeKey: "conflict@ctin.vn", Title: "Key Winner" },
              { Email: "conflict@ctin.vn", EmployeeKey: "something_else", Title: "Email Winner" },
              { Email: "blank_title@ctin.vn", Title: "  ", FullName: "Fallback FullName" },
              { Email: "blank_both@ctin.vn", Title: "  ", FullName: "  " },
            ]
          });
        }
        return createMockResponse(404);
      });

      const repo = new SharePointAuditRepository(mockContext);
      const versions = await repo.getVersions(listName, itemId);

      // Email precedence
      expect(versions[0].createdByName).toBe("Email Winner");
      // FullName fallback
      expect(versions[1].createdByName).toBe("Fallback FullName");
      // Blank both names -> keep original
      expect(versions[2].createdByName).toBe("Blank Both Orig");

      // Check specific URL components used
      const call = mockFetch.mock.calls.find(c => employeeEndpointPattern.test(c[1]));
      expect(call).toBeDefined();
      const client = call[0];
      const url = call[1] as string;
      const method = call[2];

      expect(client).toBe(mockSpHttpClient);
      expect(method).toBe("GET");
      expect(url).toContain("https://mock.url/sites/tss");
      expect(url).toContain("$select=Title,FullName,Email,EmployeeKey");
      expect(url).toContain("$top=200");
      expect(url).toContain(encodeURIComponent("(Email eq 'conflict@ctin.vn' or EmployeeKey eq 'conflict@ctin.vn')"));
    });

    it("should chunk actors > 20 per request", async () => {
      // 25 distinct actors
      const versionsData = Array.from({ length: 25 }).map((_, i) => ({
        VersionLabel: `${i}.0`,
        Editor: { LookupValue: "Orig", EMail: `user${i}@ctin.vn` }
      }));

      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(200, { value: versionsData });
        }
        if (employeeEndpointPattern.test(url)) {
          return createMockResponse(200, { value: [] });
        }
        return createMockResponse(404);
      });

      const repo = new SharePointAuditRepository(mockContext);
      await repo.getVersions(listName, itemId);

      const employeeCalls = mockFetch.mock.calls.filter(c => employeeEndpointPattern.test(c[1]));
      expect(employeeCalls.length).toBe(2); // 25 elements -> chunk of 20 and 5
      
      const firstUrl = decodeURIComponent(employeeCalls[0][1]);
      const secondUrl = decodeURIComponent(employeeCalls[1][1]);
      
      // Should have 20 elements joined by 'or' in first, 5 in second
      expect(firstUrl.match(/or EmployeeKey/g).length).toBe(20);
      expect(secondUrl.match(/or EmployeeKey/g).length).toBe(5);
    });

    it("should resolve server-relative nextLink using configured site URL", async () => {
      let requestCount = 0;
      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(200, {
            value: [
              { VersionLabel: "2.0", Editor: { LookupValue: "Orig1", EMail: "user1@ctin.vn" } },
            ]
          });
        }
        if (employeeEndpointPattern.test(url)) {
          requestCount++;
          if (requestCount === 1) {
            // First page returns relative nextLink and testing d.results fallback
            return createMockResponse(200, {
              d: {
                results: [{ Email: "nomatch@ctin.vn", Title: "No Match" }],
                __next: "/sites/tss/_api/web/lists/nextpage"
              }
            });
          }
        }
        if (url === "https://mock.url/sites/tss/_api/web/lists/nextpage") {
          requestCount++;
          return createMockResponse(200, {
            value: [{ Email: "user1@ctin.vn", Title: "User One" }],
          });
        }
        return createMockResponse(404);
      });

      const repo = new SharePointAuditRepository(mockContext);
      const versions = await repo.getVersions(listName, itemId);

      expect(versions[0].createdByName).toBe("User One");
      expect(requestCount).toBe(2);
    });

    it("should resolve relative nextLink (without leading slash)", async () => {
      let requestCount = 0;
      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(200, {
            value: [{ VersionLabel: "1.0", Editor: { LookupValue: "Orig", EMail: "user@ctin.vn" } }]
          });
        }
        if (url.includes("TSS_Employees")) {
          requestCount++;
          if (requestCount === 1) {
            return createMockResponse(200, {
              d: [{ Email: "nomatch@ctin.vn" }],
              "odata.nextLink": "next_page_token"
            });
          }
        }
        if (url === "https://mock.url/sites/tss/next_page_token") {
          requestCount++;
          return createMockResponse(200, {
            value: [{ Email: "user@ctin.vn", Title: "Relative Winner" }]
          });
        }
        return createMockResponse(404);
      });

      const repo = new SharePointAuditRepository(mockContext);
      const versions = await repo.getVersions(listName, itemId);

      expect(versions[0].createdByName).toBe("Relative Winner");
      expect(requestCount).toBe(2);
    });

    it("should handle lookup 404 gracefully (no enrichment, original kept)", async () => {
      mockFetch.mockImplementation(async (client, url) => {
        if (versionEndpointPattern.test(url)) {
          return createMockResponse(200, {
            value: [{ VersionLabel: "1.0", Editor: { LookupValue: "Original Name", EMail: "fail@ctin.vn" } }]
          });
        }
        if (employeeEndpointPattern.test(url)) {
          return createMockResponse(404);
        }
        return createMockResponse(500);
      });

      const repo = new SharePointAuditRepository(mockContext);
      const versions = await repo.getVersions(listName, itemId);

      expect(versions[0].createdByName).toBe("Original Name");
    });
  });
});

