const fix = require("../../../.docs/knowledge/sharepoint/import-data/fix-project-device-vendor-20260908.console.js");

type Target = {
  id: number;
  serialNumber: string;
  projectCode: string;
  sourceRow: number;
  reportRow: number;
  expectedCurrentVendor: string;
  targetVendor: string;
};

const okJson = (status: number, body: unknown, etag?: string) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 204 ? "No Content" : "OK",
  headers: { get: (name: string) => name.toLowerCase() === "etag" ? etag || null : null },
  json: async () => body,
  text: async () => JSON.stringify(body)
});

const makeLogger = () => ({
  log: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  table: jest.fn()
});

const toId = (url: string | URL): number => {
  const match = String(url).match(/items\((\d+)\)/);
  return match && match[1] ? Number(match[1]) : 0;
};

const deviceBody = (target: Target, vendorCode = target.expectedCurrentVendor, vendorId = 35) => ({
  Id: target.id,
  SerialNumberNormalized: target.serialNumber,
  VendorId: { Id: vendorId, VendorID: vendorCode },
  "@odata.etag": `W/\"${target.id}\"`
});

const vendorRows = [
  { Id: 35, VendorID: "UNKNOWN" },
  { Id: 101, VendorID: "Cisco" },
  { Id: 102, VendorID: "LG" },
  { Id: 103, VendorID: "Ascent" },
  { Id: 104, VendorID: "Ficer" }
];

describe("ProjectDeviceVendor20260908 correction helper", () => {
  it("exports the exact fixed scope of 79 UNKNOWN rows and 5 THVNCBB20397 rows", () => {
    const rows: Target[] = fix.TARGET_ROWS;
    const unknownRows = rows.filter((row) => row.expectedCurrentVendor === "UNKNOWN");
    const projectRows = rows.filter((row) => row.projectCode === "THVNCBB20397");

    expect(fix.FIX_MANIFEST.siteUrl).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(fix.FIX_MANIFEST.devicesListTitle).toBe("TSS_Devices");
    expect(fix.FIX_MANIFEST.vendorsListTitle).toBe("TSS_Vendor");
    expect(fix.FIX_MANIFEST.targetField).toBe("VendorIdId");
    expect(fix.FIX_MANIFEST.confirmationCode).toBe("APPLY_84_DEVICE_VENDOR_FIXES_20260908");
    expect(rows).toHaveLength(84);
    expect(new Set(rows.map((row) => row.id)).size).toBe(84);
    expect(new Set(rows.map((row) => row.serialNumber)).size).toBe(84);
    expect(unknownRows).toHaveLength(79);
    expect(unknownRows.filter((row) => row.targetVendor === "Cisco")).toHaveLength(75);
    expect(unknownRows.filter((row) => row.targetVendor === "LG")).toHaveLength(4);
    expect(projectRows).toHaveLength(5);
    expect(projectRows.every((row) => row.targetVendor === "Ascent")).toBe(true);
    expect(projectRows.filter((row) => row.expectedCurrentVendor === "Ficer")).toHaveLength(4);
    expect(projectRows.filter((row) => row.expectedCurrentVendor === "Cisco")).toHaveLength(1);
  });

  it("dry-run reads lookup child fields and never requests a digest or write", async () => {
    const targets: Target[] = fix.TARGET_ROWS.slice(0, 2);
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      if (String(url).includes("TSS_Vendor")) return okJson(200, { value: vendorRows });
      const target = targets.find((row) => row.id === toId(url));
      return okJson(200, deviceBody(target as Target));
    });

    const result = await fix.fixProjectDeviceVendor20260908({
      targets,
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false
    });

    expect(result.apply).toBe(false);
    expect(result.plan.summary.ready).toBe(2);
    expect(fetchImpl.mock.calls.every((call) => ((call[1] && call[1].method) || "GET") === "GET")).toBe(true);
    expect(fetchImpl.mock.calls.some((call) => String(call[0]).includes("/_api/contextinfo"))).toBe(false);
    const deviceCalls = fetchImpl.mock.calls.filter((call) => String(call[0]).includes("TSS_Devices"));
    expect(deviceCalls.every((call) => String(call[0]).includes("VendorId/Id,VendorId/VendorID"))).toBe(true);
    expect(deviceCalls.every((call) => String(call[0]).includes("$expand=VendorId"))).toBe(true);
  });

  it("blocks serial drift, unexpected current vendor, missing ETag, and unresolved target vendor", async () => {
    const base: Target = fix.TARGET_ROWS.find((row: Target) => row.expectedCurrentVendor === "UNKNOWN");
    const targets: Target[] = [
      { ...base, id: 9001, serialNumber: "BAD-SERIAL" },
      { ...base, id: 9002, serialNumber: "CHANGED-VENDOR" },
      { ...base, id: 9003, serialNumber: "NO-ETAG" },
      { ...base, id: 9004, serialNumber: "NO-TARGET", targetVendor: "Missing vendor" }
    ];
    const fetchImpl = jest.fn(async (url: string) => {
      if (String(url).includes("TSS_Vendor")) return okJson(200, { value: vendorRows });
      const target = targets.find((row) => row.id === toId(url)) as Target;
      if (target.id === 9001) return okJson(200, { ...deviceBody(target), SerialNumberNormalized: "OTHER" });
      if (target.id === 9002) return okJson(200, deviceBody(target, "Cisco", 101));
      if (target.id === 9003) {
        const body = deviceBody(target);
        delete (body as { "@odata.etag"?: string })["@odata.etag"];
        return okJson(200, body);
      }
      return okJson(200, deviceBody(target));
    });

    const plan = await fix.buildDeviceVendorCorrectionPlan({ targets, fetchImpl, logger: makeLogger() });
    const statuses = Object.fromEntries(plan.rows.map((row: { id: number; status: string }) => [row.id, row.status]));

    expect(statuses[9001]).toBe(fix.STATUS_SERIAL_MISMATCH);
    expect(statuses[9002]).toBe(fix.STATUS_UNEXPECTED_VENDOR);
    expect(statuses[9003]).toBe(fix.STATUS_MISSING_ETAG);
    expect(statuses[9004]).toBe(fix.STATUS_TARGET_VENDOR);
    expect(plan.summary.conflicts).toBe(4);
  });

  it("blocks duplicate vendor codes instead of choosing an arbitrary lookup item", async () => {
    const target: Target = fix.TARGET_ROWS.find((row: Target) => row.targetVendor === "LG");
    const fetchImpl = jest.fn(async (url: string) => {
      if (String(url).includes("TSS_Vendor")) {
        return okJson(200, { value: [...vendorRows, { Id: 202, VendorID: " lg " }] });
      }
      return okJson(200, deviceBody(target));
    });

    const plan = await fix.buildDeviceVendorCorrectionPlan({ targets: [target], fetchImpl, logger: makeLogger() });
    expect(plan.rows[0].status).toBe(fix.STATUS_TARGET_VENDOR);
    expect(plan.rows[0].canApply).toBe(false);
  });

  it("requires the exact apply confirmation before any request", async () => {
    const fetchImpl = jest.fn();
    await expect(fix.fixProjectDeviceVendor20260908({
      apply: true,
      confirmationCode: "WRONG",
      targets: fix.TARGET_ROWS.slice(0, 1),
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false
    })).rejects.toThrow("APPLY_84_DEVICE_VENDOR_FIXES_20260908");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("writes only numeric VendorIdId with MERGE and the preflight ETag, then verifies readback", async () => {
    const target: Target = fix.TARGET_ROWS.find((row: Target) => row.targetVendor === "LG");
    let updated = false;
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
      if (String(url).includes("TSS_Vendor")) return okJson(200, { value: vendorRows });
      if (String(url).includes("/_api/contextinfo")) {
        return okJson(200, { d: { GetContextWebInformation: { FormDigestValue: "digest" } } });
      }
      if (init?.method === "POST") {
        expect(init.headers?.["X-HTTP-Method"]).toBe("MERGE");
        expect(init.headers?.["IF-MATCH"]).toBe(`W/\"${target.id}\"`);
        expect(JSON.parse(init.body || "{}")).toEqual({ VendorIdId: 102 });
        updated = true;
        return okJson(204, {});
      }
      return okJson(200, deviceBody(target, updated ? "LG" : "UNKNOWN", updated ? 102 : 35));
    });

    const result = await fix.fixProjectDeviceVendor20260908({
      apply: true,
      confirmationCode: fix.APPLY_CONFIRMATION_CODE,
      targets: [target],
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false
    });

    expect(result.summary.updated).toBe(1);
    expect(result.summary.verified).toBe(1);
    expect(result.summary.failed).toBe(0);
    expect(result.summary.verifyFailures).toBe(0);
  });

  it("does not write a device that is already correct", async () => {
    const target: Target = fix.TARGET_ROWS.find((row: Target) => row.targetVendor === "LG");
    const fetchImpl = jest.fn(async (url: string) => {
      if (String(url).includes("TSS_Vendor")) return okJson(200, { value: vendorRows });
      return okJson(200, deviceBody(target, "LG", 102));
    });

    const result = await fix.fixProjectDeviceVendor20260908({
      apply: true,
      confirmationCode: fix.APPLY_CONFIRMATION_CODE,
      targets: [target],
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false
    });

    expect(result.summary.alreadyCorrect).toBe(1);
    expect(result.summary.updated).toBe(0);
    expect(fetchImpl.mock.calls.some((call) => String(call[0]).includes("/_api/contextinfo"))).toBe(false);
    expect(fetchImpl.mock.calls.filter((call) => call[1]?.method === "POST")).toHaveLength(0);
  });
});
