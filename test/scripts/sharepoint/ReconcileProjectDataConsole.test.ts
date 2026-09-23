const { parseWorkbook, readSnapshot, reconcileProjectData, resolveTargetSite, validateSite } = require("../../../scripts/sharepoint/reconcile-project-data-console.js");
import * as fs from "fs";
import * as path from "path";
import * as vm from "vm";

describe("reconcileProjectData", () => {
  const snapshot = {
    projects: [{ Id: 10, ProjectCode: "PRJ-01", ProjectName: "Project One", CustomerId: { CustomerCode: "CUS" } }],
    projectPos: [{ Id: 20, ProjectId: { Id: 10 }, POCode: "PO-01", ServiceStartDate: "2025-01-01", ServiceEndDate: "2025-12-31" }],
    devices: [{ Id: 30, SerialNumberNormalized: "SN-01", DeviceName: "Storage", PartNumber: "PN-01", VendorId: { VendorID: "HPE" } }],
    assignments: [{
      Id: 40,
      ProjectId: { Id: 10 },
      ProjectPOId: { Id: 20 },
      DeviceId: { Id: 30 },
      SupportStartAt: "2025-02-01",
      SupportEndAt: "2026-01-31",
      IsActive: true,
    }],
  };

  it("reports a row as matched when project, PO, device and support period agree", () => {
    const result = reconcileProjectData([{
      sourceRow: 2,
      projectCode: "PRJ-01",
      projectName: "Project One",
      po: "PO-01",
      deviceName: "Storage",
      partNumber: "PN-01",
      serialNumber: "SN-01",
      customer: "CUS",
      supplier: "HPE",
      startDate: "2025-01-01",
      endDate: "2025-12-31",
      startDateSup: "2025-02-01",
      endDateSup: "2026-01-31",
    }], snapshot);

    expect(result.summary).toMatchObject({ sourceRows: 1, matchedRows: 1, issueRows: 0, issueCount: 0 });
    expect(result.issues).toEqual([]);
  });

  it("reports missing records and a missing Project-PO-Device assignment", () => {
    const result = reconcileProjectData([
      { sourceRow: 2, projectCode: "MISSING", po: "", serialNumber: "SN-X" },
      { sourceRow: 3, projectCode: "PRJ-01", po: "PO-X", serialNumber: "SN-01" },
    ], snapshot);

    expect(result.issues.map((issue: { code: string }) => issue.code)).toEqual([
      "PROJECT_NOT_FOUND",
      "DEVICE_NOT_FOUND",
      "PO_NOT_FOUND",
      "ASSIGNMENT_NOT_FOUND",
    ]);
    expect(result.summary).toMatchObject({ sourceRows: 2, matchedRows: 0, issueRows: 2, issueCount: 4 });
  });

  it("reports PO dates, device fields and support dates that differ", () => {
    const result = reconcileProjectData([{
      sourceRow: 9,
      projectCode: "PRJ-01",
      projectName: "Changed",
      po: "PO-01",
      deviceName: "Other device",
      partNumber: "PN-X",
      serialNumber: "SN-01",
      customer: "OTHER",
      supplier: "Dell",
      startDate: "2025-03-01",
      endDate: "2025-11-30",
      startDateSup: "2025-04-01",
      endDateSup: "2026-03-31",
    }], snapshot);

    const fields = result.issues.map((issue: { field: string }) => issue.field);
    expect(fields).toEqual(expect.arrayContaining([
      "ProjectName", "Customer", "POStartDate", "POEndDate", "DeviceName", "PartNumber", "Supplier",
      "SupportStartAt", "SupportEndAt",
    ]));
    expect(result.summary.matchedRows).toBe(0);
  });

  it("matches a historical support period without PO by project, device and dates", () => {
    const historicalSnapshot = {
      ...snapshot,
      assignments: [{
        Id: 41,
        ProjectId: { Id: 10 },
        ProjectPOId: null,
        DeviceId: { Id: 30 },
        SupportStartAt: "2024-01-01",
        SupportEndAt: "2024-12-31",
        IsActive: true,
      }],
    };

    const result = reconcileProjectData([{
      sourceRow: 12,
      projectCode: "PRJ-01",
      po: "",
      serialNumber: "SN-01",
      startDateSup: "2024-01-01",
      endDateSup: "2024-12-31",
    }], historicalSnapshot);

    expect(result.summary.matchedRows).toBe(1);
    expect(result.issues).toEqual([]);
  });

  it("keeps the original Excel row number when blank rows are skipped", async () => {
    const rows: Record<number, unknown[]> = {
      1: [undefined, "ProjectCode", "SerialNumber", "StartDateSup"],
      3: [undefined, "PRJ-01", "SN-01", "01/02/2025"],
    };
    class Workbook {
      public worksheets = [{
        name: "Tổng hợp",
        getRow: (rowNumber: number) => ({ values: rows[rowNumber] || [] }),
        eachRow: (_options: unknown, callback: (row: { values: unknown[] }, rowNumber: number) => void) => {
          callback({ values: rows[1] }, 1);
          callback({ values: rows[3] }, 3);
        },
      }];
      public xlsx = { load: async () => undefined };
      public getWorksheet = () => this.worksheets[0];
    }
    const file = { arrayBuffer: async () => new ArrayBuffer(0) };

    await expect(parseWorkbook(file, { Workbook })).resolves.toEqual([expect.objectContaining({
      sourceRow: 3,
      projectCode: "PRJ-01",
      serialNumber: "SN-01",
      startDateSup: "2025-02-01",
    })]);
  });

  it("allows only the two approved CTIN SharePoint sites", () => {
    expect(validateSite("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat/SitePages/Home.aspx"))
      .toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(() => validateSite("https://example.test/sites/ho-tro-ky-thuat"))
      .toThrow("Sai site SharePoint");
  });

  it("targets production when no site override is supplied", () => {
    expect(resolveTargetSite()).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(resolveTargetSite({ siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite" }))
      .toBe("https://ctinhn.sharepoint.com/sites/TestSite");
  });

  it("reads the four SharePoint lists using GET requests only", async () => {
    const requests: Array<{ url: string; init: { method?: string; credentials?: string } }> = [];
    const fetchImpl = async (url: string, init: { method?: string; credentials?: string }) => {
      requests.push({ url, init });
      return { ok: true, json: async () => ({ value: [] }) };
    };

    await expect(readSnapshot("https://ctinhn.sharepoint.com/sites/TestSite", fetchImpl)).resolves.toEqual({
      projects: [], projectPos: [], devices: [], assignments: [],
    });
    expect(requests).toHaveLength(4);
    expect(requests.every(request => !request.init.method && request.init.credentials === "same-origin")).toBe(true);
    expect(requests.map(request => request.url)).toEqual(expect.arrayContaining([
      expect.stringContaining("getByTitle('TSS_Projects')"),
      expect.stringContaining("getByTitle('TSS_ProjectPOs')"),
      expect.stringContaining("getByTitle('TSS_Devices')"),
      expect.stringContaining("getByTitle('TSS_ProjectPODevices')"),
    ]));
  });

  it("continues through SharePoint odata.nextLink pages", async () => {
    const siteUrl = "https://ctinhn.sharepoint.com/sites/TestSite";
    const nextUrl = `${siteUrl}/_api/project-page-2`;
    const fetchImpl = async (url: string) => {
      if (url.includes("getByTitle('TSS_Projects')")) {
        return { ok: true, json: async () => ({ value: [{ Id: 1 }], "odata.nextLink": nextUrl }) };
      }
      if (url === nextUrl) return { ok: true, json: async () => ({ value: [{ Id: 2 }] }) };
      return { ok: true, json: async () => ({ value: [] }) };
    };

    const snapshot = await readSnapshot(siteUrl, fetchImpl);

    expect(snapshot.projects.map((project: { Id: number }) => project.Id)).toEqual([1, 2]);
  });

  it("exposes ExcelJS even when the SharePoint page has an AMD loader", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "../../../scripts/sharepoint/reconcile-project-data-console.bundle.js"), "utf8");
    const define = Object.assign(() => undefined, { amd: true });
    const context = { console, define, setTimeout, clearTimeout, URL, Blob, TextEncoder, TextDecoder };

    vm.createContext(context);
    vm.runInContext(bundle, context, { timeout: 10000 });

    expect((context as { ExcelJS?: unknown }).ExcelJS).toBeDefined();
    expect(typeof (context as { reconcileProjectDataFromExcel?: unknown }).reconcileProjectDataFromExcel).toBe("function");
  });
});
