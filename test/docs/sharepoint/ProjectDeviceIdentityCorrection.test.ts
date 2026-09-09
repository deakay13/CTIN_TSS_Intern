const fix = require("../../../.docs/knowledge/sharepoint/import-data/fix-project-device-identity-20260908.console.js");

const okJson = (status: number, body: unknown, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 204 ? "No Content" : "OK",
  headers: { get: (name: string) => headers[name] || headers[name.toLowerCase()] || null },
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

const currentExpected = (target: any) => ({
  Id: target.id,
  SerialNumberNormalized: target.serialNumber,
  PartNumber: target.fields.PartNumber.expected,
  DeviceName: target.fields.DeviceName ? target.fields.DeviceName.expected : `DEVICE-${target.id}`,
  "@odata.etag": `W/"${target.id}"`
});

describe("ProjectDeviceIdentity20260908 correction helper", () => {
  it("exports exactly 44 devices and 46 scoped field corrections", () => {
    expect(fix.FIX_MANIFEST.siteUrl).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(fix.FIX_MANIFEST.listTitle).toBe("TSS_Devices");
    expect(fix.FIX_MANIFEST.projectCode).toBe("DUMBCBB23165");
    expect(fix.FIX_MANIFEST.confirmationCode).toBe("APPLY_44_DEVICE_IDENTITY_FIXES_20260908");
    expect(fix.TARGET_ROWS).toHaveLength(44);
    expect(new Set(fix.TARGET_ROWS.map((target: any) => target.id)).size).toBe(44);
    expect(new Set(fix.TARGET_ROWS.map((target: any) => target.serialNumber)).size).toBe(44);
    expect(new Set(fix.TARGET_ROWS.map((target: any) => target.projectCode))).toEqual(new Set(["DUMBCBB23165"]));
    expect(fix.TARGET_ROWS.reduce((total: number, target: any) => total + Object.keys(target.fields).length, 0)).toBe(46);
    expect(fix.TARGET_ROWS.every((target: any) => {
      return target.fields.PartNumber.expected === "A9K-4HG-FLEX-FC / A9K-4HG-FLEX-SE"
        && target.fields.PartNumber.target === "A9K-4HG-FLEX-FC";
    })).toBe(true);

    const nameTargets = fix.TARGET_ROWS.filter((target: any) => target.fields.DeviceName);
    expect(nameTargets).toEqual([
      expect.objectContaining({ id: 31390, fields: expect.objectContaining({ DeviceName: { expected: "MTC-VTULDN11", target: "MTC-VTUVTU11" } }) }),
      expect.objectContaining({ id: 31396, fields: expect.objectContaining({ DeviceName: { expected: "MTC-VTUVTU11", target: "MTC-VTULDN11" } }) })
    ]);
  });

  it("dry-run uses GET only and never requests a digest", async () => {
    const targets = fix.TARGET_ROWS.slice(0, 2);
    const targetById = Object.fromEntries(targets.map((target: any) => [target.id, target]));
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      const target = targetById[toId(url)];
      return okJson(200, currentExpected(target));
    });

    const result = await fix.fixProjectDeviceIdentity20260908({
      targets, fetchImpl, logger: makeLogger(), downloadCsv: false, concurrency: 2
    });

    expect(result.apply).toBe(false);
    expect(result.plan.summary.ready).toBe(2);
    expect(result.summary.plannedFieldUpdates).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls.every((call) => (call[1]?.method || "GET") === "GET")).toBe(true);
    expect(fetchImpl.mock.calls.some((call) => String(call[0]).includes("/_api/contextinfo"))).toBe(false);
  });

  it("blocks a whole device when an expected field no longer has the audited value", async () => {
    const target = fix.TARGET_ROWS.find((row: any) => row.id === 31390);
    const fetchImpl = jest.fn(async () => okJson(200, {
      ...currentExpected(target),
      DeviceName: "MTC-CHANGED-BY-OTHER-USER"
    }));

    const plan = await fix.buildDeviceIdentityCorrectionPlan({
      targets: [target], fetchImpl, logger: makeLogger()
    });

    expect(plan.rows[0]).toMatchObject({
      status: fix.STATUS_FIELD_VALUE,
      canApply: false,
      patch: {},
      conflicts: [expect.objectContaining({ fieldName: "DeviceName" })]
    });
  });

  it("blocks apply before reading when the confirmation code is absent or wrong", async () => {
    const fetchImpl = jest.fn();

    await expect(fix.fixProjectDeviceIdentity20260908({
      apply: true, confirmationCode: "WRONG", targets: fix.TARGET_ROWS.slice(0, 1),
      fetchImpl, logger: makeLogger()
    })).rejects.toThrow(fix.APPLY_CONFIRMATION_CODE);

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("writes both scoped fields for a swapped-name device using ETag and verifies readback", async () => {
    const target = fix.TARGET_ROWS.find((row: any) => row.id === 31390);
    let readCount = 0;
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => {
      if (String(url).includes("/_api/contextinfo")) {
        return okJson(200, { d: { GetContextWebInformation: { FormDigestValue: "digest-value" } } });
      }
      const method = init?.method || "GET";
      if (method === "POST") return okJson(204, {});
      readCount += 1;
      return okJson(200, readCount === 1
        ? currentExpected(target)
        : {
            ...currentExpected(target),
            PartNumber: target.fields.PartNumber.target,
            DeviceName: target.fields.DeviceName.target
          });
    });

    const result = await fix.fixProjectDeviceIdentity20260908({
      apply: true, confirmationCode: fix.APPLY_CONFIRMATION_CODE, targets: [target],
      fetchImpl, logger: makeLogger(), concurrency: 1
    });

    expect(result.writes).toEqual([expect.objectContaining({ id: 31390, status: "updated", fields: ["PartNumber", "DeviceName"] })]);
    expect(result.verification).toEqual([expect.objectContaining({ id: 31390, verified: true })]);
    const writeCall = fetchImpl.mock.calls.find((call) => call[1]?.method === "POST" && !String(call[0]).includes("/_api/contextinfo"));
    expect(writeCall).toBeDefined();
    expect(String(writeCall[0])).toContain("/items(31390)");
    expect(String(writeCall[0])).not.toContain("?$");
    expect(writeCall[1].headers["IF-MATCH"]).toBe('W/"31390"');
    expect(writeCall[1].headers["X-HTTP-Method"]).toBe("MERGE");
    expect(JSON.parse(writeCall[1].body)).toEqual({
      PartNumber: "A9K-4HG-FLEX-FC",
      DeviceName: "MTC-VTUVTU11"
    });
  });

  it("writes only the remaining stale field when the other target field is already correct", async () => {
    const target = fix.TARGET_ROWS.find((row: any) => row.id === 31390);
    let readCount = 0;
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      if (String(url).includes("/_api/contextinfo")) {
        return okJson(200, { d: { GetContextWebInformation: { FormDigestValue: "digest-value" } } });
      }
      if (init?.method === "POST") return okJson(204, {});
      readCount += 1;
      return okJson(200, readCount === 1
        ? { ...currentExpected(target), PartNumber: target.fields.PartNumber.target }
        : {
            ...currentExpected(target),
            PartNumber: target.fields.PartNumber.target,
            DeviceName: target.fields.DeviceName.target
          });
    });

    const result = await fix.fixProjectDeviceIdentity20260908({
      apply: true, confirmationCode: fix.APPLY_CONFIRMATION_CODE, targets: [target],
      fetchImpl, logger: makeLogger(), concurrency: 1
    });

    expect(result.writes[0].fields).toEqual(["DeviceName"]);
    const writeCall = fetchImpl.mock.calls.find((call) => call[1]?.method === "POST" && !String(call[0]).includes("/_api/contextinfo"));
    expect(JSON.parse(writeCall[1].body)).toEqual({ DeviceName: "MTC-VTUVTU11" });
  });

  it("does not request a digest or write when all targeted values are already correct", async () => {
    const target = fix.TARGET_ROWS.find((row: any) => row.id === 31390);
    const fetchImpl = jest.fn(async () => okJson(200, {
      ...currentExpected(target),
      PartNumber: target.fields.PartNumber.target,
      DeviceName: target.fields.DeviceName.target
    }));

    const result = await fix.fixProjectDeviceIdentity20260908({
      apply: true, confirmationCode: fix.APPLY_CONFIRMATION_CODE, targets: [target],
      fetchImpl, logger: makeLogger()
    });

    expect(result.writes).toEqual([]);
    expect(result.verification).toEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("shares one digest for concurrent writes and reports failed verification", async () => {
    const targets = fix.TARGET_ROWS.slice(0, 2);
    const state: Record<number, { reads: number; updated: boolean }> = {};
    let digestCalls = 0;
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      if (String(url).includes("/_api/contextinfo")) {
        digestCalls += 1;
        return okJson(200, { d: { GetContextWebInformation: { FormDigestValue: "shared-digest" } } });
      }
      const id = toId(url);
      state[id] = state[id] || { reads: 0, updated: false };
      if (init?.method === "POST") {
        state[id].updated = true;
        return okJson(204, {});
      }
      state[id].reads += 1;
      const target = targets.find((row: any) => row.id === id);
      if (state[id].reads === 1) return okJson(200, currentExpected(target));
      if (id === targets[0].id) {
        return okJson(200, { ...currentExpected(target), PartNumber: target.fields.PartNumber.target });
      }
      return okJson(200, currentExpected(target));
    });

    const result = await fix.fixProjectDeviceIdentity20260908({
      apply: true, confirmationCode: fix.APPLY_CONFIRMATION_CODE, targets,
      fetchImpl, logger: makeLogger(), concurrency: 2
    });

    expect(digestCalls).toBe(1);
    expect(result.summary.updated).toBe(2);
    expect(result.summary.verified).toBe(1);
    expect(result.summary.verifyFailures).toBe(1);
  });
});
