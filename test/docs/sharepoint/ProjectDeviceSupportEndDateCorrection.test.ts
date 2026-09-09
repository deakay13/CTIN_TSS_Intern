const fix = require("../../../.docs/knowledge/sharepoint/import-data/fix-project-device-support-end-date-20260908.console.js");

const okJson = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 204 ? "No Content" : "OK",
  headers: {
    get: () => null
  },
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
  if (!match || !match[1]) return 0;
  return Number(match[1]);
};

const statusMap = <T extends { id: number }>(rows: T[]) => rows.reduce((acc, row) => {
  acc[row.id] = row;
  return acc;
}, {} as Record<number, T>);

describe("ProjectDeviceSupportEndDate20260908 correction helper", () => {
  it("exports fixed manifest with 88 exact project targets", () => {
    expect(fix.FIX_MANIFEST.siteUrl).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(fix.FIX_MANIFEST.listTitle).toBe("TSS_Devices");
    expect(fix.FIX_MANIFEST.projectCode).toBe("DUMBCBB23165");
    expect(fix.FIX_MANIFEST.expectedCurrentValue).toBe("2025-07-28");
    expect(fix.FIX_MANIFEST.targetValue).toBe("2025-09-26");
    expect(fix.FIX_MANIFEST.confirmationCode).toBe("APPLY_88_SUPPORT_END_DATES_20260908");
    expect(fix.TARGET_ROWS).toHaveLength(88);
    expect(new Set(fix.TARGET_ROWS.map((row: any) => row.id)).size).toBe(88);
    expect(new Set(fix.TARGET_ROWS.map((row: any) => row.serialNumber)).size).toBe(88);
    expect(new Set(fix.TARGET_ROWS.map((row: any) => row.projectCode))).toEqual(new Set(["DUMBCBB23165"]));
    expect(fix.TARGET_ROWS.every((row: any) => row.expectedCurrentValue === "2025-07-28")).toBe(true);
    expect(fix.TARGET_ROWS.every((row: any) => row.targetValue === "2025-09-26")).toBe(true);
  });

  it("dry-run evaluates all rows with GET-only requests and no request digest", async () => {
    const targets = fix.TARGET_ROWS.slice(0, 2);
    const byId = statusMap(targets);
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      const id = toId(url);
      return okJson(200, {
        Id: id,
        SerialNumberNormalized: byId[id].serialNumber,
        SupportEndAt: "2025-07-28",
        "@odata.etag": "W/\"etag\""
      });
    });

    const logger = makeLogger();
    const result = await fix.fixProjectDeviceSupportEndDate20260908({
      apply: false,
      targets,
      fetchImpl,
      logger,
      downloadCsv: false
    });

    expect(result.apply).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(targets.length);
    expect(fetchImpl.mock.calls.every((call) => {
      const init = (call[1] || {}) as { method?: string };
      return (init.method || "GET").toUpperCase() === "GET";
    })).toBe(true);
    expect(fetchImpl.mock.calls.some((call) => String(call[0]).includes("/_api/contextinfo"))).toBe(false);
    expect(result.plan.summary.ready).toBe(2);
    expect(logger.table).toHaveBeenCalled();
  });

  it("marks conflicts for missing item, serial mismatch, unexpected date, and missing ETag", async () => {
    const targets = [
      { id: 111, serialNumber: "READY-1", projectCode: "DUMBCBB23165", sourceRow: 1, reportRow: 1, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" },
      { id: 112, serialNumber: "BAD-SERIAL", projectCode: "DUMBCBB23165", sourceRow: 2, reportRow: 2, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" },
      { id: 113, serialNumber: "BAD-DATE", projectCode: "DUMBCBB23165", sourceRow: 3, reportRow: 3, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" },
      { id: 114, serialNumber: "MISSING-ETAG", projectCode: "DUMBCBB23165", sourceRow: 4, reportRow: 4, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" },
      { id: 115, serialNumber: "MISSING-ITEM", projectCode: "DUMBCBB23165", sourceRow: 5, reportRow: 5, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" }
    ];

    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      const id = toId(url);
      if (id === 112) {
        return okJson(200, { Id: 112, SerialNumberNormalized: "DIFFERENT", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"2\"" });
      }
      if (id === 113) {
        return okJson(200, { Id: 113, SerialNumberNormalized: "BAD-DATE", SupportEndAt: "2025-06-15", "@odata.etag": "W/\"3\"" });
      }
      if (id === 114) {
        return okJson(200, { Id: 114, SerialNumberNormalized: "MISSING-ETAG", SupportEndAt: "2025-07-28" });
      }
      if (id === 115) {
        return { ok: false, status: 404, statusText: "Not Found", headers: { get: () => null }, json: async () => ({}), text: async () => "missing" };
      }
      return okJson(200, { Id: 111, SerialNumberNormalized: "READY-1", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"1\"" });
    });

    const logger = makeLogger();
    const result = await fix.buildSupportEndDateCorrectionPlan({
      targets,
      fetchImpl,
      logger,
      concurrency: 5
    });

    const statuses = Object.fromEntries(
      result.rows.map((row: any) => [row.id, row.status])
    );
    expect(statuses[111]).toBe(fix.STATUS_READY);
    expect(statuses[112]).toBe(fix.STATUS_SERIAL_MISMATCH);
    expect(statuses[113]).toBe(fix.STATUS_UNEXPECTED_VALUE);
    expect(statuses[114]).toBe(fix.STATUS_MISSING_ETAG);
    expect(statuses[115]).toBe(fix.STATUS_MISSING_ITEM);
  });

  it("requires exact confirmation for apply path and does not request write without it", async () => {
    const targets = fix.TARGET_ROWS.slice(0, 1);
    const fetchImpl = jest.fn(async (url: string) => {
      const id = toId(url);
      return okJson(200, { Id: id, SerialNumberNormalized: targets[0].serialNumber, SupportEndAt: "2025-07-28", "@odata.etag": "W/\"1\"" });
    });

    await expect(fix.fixProjectDeviceSupportEndDate20260908({
      apply: true,
      confirmationCode: "WRONG_CONFIRM",
      targets,
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false
    })).rejects.toThrow("APPLY_88_SUPPORT_END_DATES_20260908");
    expect(fetchImpl).toHaveBeenCalledTimes(0);
  });

  it("writes with MERGE using IF-MATCH etag and only SupportEndAt payload", async () => {
    const targets = [
      { id: 201, serialNumber: "SERIAL-WRITE", projectCode: "DUMBCBB23165", sourceRow: 1, reportRow: 1, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" }
    ];

    const preflight = okJson(200, { Id: 201, SerialNumberNormalized: "SERIAL-WRITE", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"abc\"" });
    const digest = { ok: true, status: 200, statusText: "OK", headers: { get: () => null }, text: async () => JSON.stringify({ d: { GetContextWebInformation: { FormDigestValue: "digest-value" } } }) };
    const write = okJson(204, {});
    const verify = okJson(200, { Id: 201, SerialNumberNormalized: "SERIAL-WRITE", SupportEndAt: "2025-09-26", "@odata.etag": "W/\"abc\"" });
    const responses = [preflight, digest, write, verify];

    const fetchImpl = jest.fn(async (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => responses.shift() as any);

    const logger = makeLogger();
    const result = await fix.fixProjectDeviceSupportEndDate20260908({
      apply: true,
      confirmationCode: fix.APPLY_CONFIRMATION_CODE,
      targets,
      fetchImpl,
      logger,
      downloadCsv: false,
      concurrency: 1
    });

    expect(result.summary.attemptedWrites).toBe(1);
    expect(result.writes[0].status).toBe("updated");
    expect(fetchImpl).toHaveBeenCalledTimes(4);

    const writeCall = fetchImpl.mock.calls[2];
    expect(writeCall[1]).toBeDefined();
    expect(String(writeCall[0]).includes("/_api/web/lists/getbytitle('TSS_Devices')/items(201)")).toBe(true);
    expect(String(writeCall[0]).includes("?$")).toBe(false);
    expect(writeCall[1].method).toBe("POST");
    expect(writeCall[1].headers["Content-Type"]).toBe("application/json;odata=nometadata");
    expect(writeCall[1].headers["X-HTTP-Method"]).toBe("MERGE");
    expect(writeCall[1].headers["IF-MATCH"]).toBe("W/\"abc\"");
    const payload = JSON.parse(writeCall[1].body as string);
    expect(payload).toEqual({ SupportEndAt: "2025-09-26" });
    expect(Object.keys(payload)).toHaveLength(1);
    expect(result.verification[0]).toMatchObject({ id: 201, verified: true });
  });

  it("skips already-correct rows and performs zero writes", async () => {
    const targets = [
      { id: 301, serialNumber: "SERIAL-OK", projectCode: "DUMBCBB23165", sourceRow: 1, reportRow: 1, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" }
    ];
    const fetchImpl = jest.fn(async (url: string) => {
      const id = toId(url);
      return okJson(200, { Id: id, SerialNumberNormalized: "SERIAL-OK", SupportEndAt: "2025-09-26", "@odata.etag": "W/\"skip\"" });
    });

    const result = await fix.fixProjectDeviceSupportEndDate20260908({
      apply: true,
      confirmationCode: fix.APPLY_CONFIRMATION_CODE,
      targets,
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false
    });

    expect(result.summary.attemptedWrites).toBe(0);
    expect(result.writes).toHaveLength(0);
    expect(result.verification).toHaveLength(0);
    expect(fetchImpl.mock.calls.every((call) => (call[1]?.method || "GET") === "GET")).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalledWith(expect.stringContaining("/_api/contextinfo"), expect.anything());
  });

  it("verifies attempted IDs and marks verified vs failed after write", async () => {
    const targets = [
      { id: 401, serialNumber: "VERIFY-YES", projectCode: "DUMBCBB23165", sourceRow: 1, reportRow: 1, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" },
      { id: 402, serialNumber: "VERIFY-NO", projectCode: "DUMBCBB23165", sourceRow: 2, reportRow: 2, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" }
    ];

    const getState = { 401: 0, 402: 0 };
    let digestCount = 0;
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      const method = (init?.method || "GET").toUpperCase();
      if (String(url).includes("/_api/contextinfo")) {
        digestCount += 1;
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: { get: () => null },
          json: async () => ({}),
          text: async () => JSON.stringify({ d: { GetContextWebInformation: { FormDigestValue: "digest-2" } } })
        };
      }

      const id = toId(url);
      if (method === "GET") {
        const state = getState[id] || 0;
        getState[id] = state + 1;
        if (id === 401 && state === 0) return okJson(200, { Id: 401, SerialNumberNormalized: "VERIFY-YES", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"1\"" });
        if (id === 402 && state === 0) return okJson(200, { Id: 402, SerialNumberNormalized: "VERIFY-NO", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"2\"" });
        if (id === 401) return okJson(200, { Id: 401, SerialNumberNormalized: "VERIFY-YES", SupportEndAt: "2025-09-26", "@odata.etag": "W/\"1\"" });
        return okJson(200, { Id: 402, SerialNumberNormalized: "VERIFY-NO", SupportEndAt: "2025-01-01", "@odata.etag": "W/\"2\"" });
      }

      return okJson(204, {});
    });

    const result = await fix.fixProjectDeviceSupportEndDate20260908({
      apply: true,
      confirmationCode: fix.APPLY_CONFIRMATION_CODE,
      targets,
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false,
      concurrency: 2
    });

    expect(result.writes).toHaveLength(2);
    expect(result.writes.every((item: any) => item.status === "updated")).toBe(true);
    expect(result.verification).toHaveLength(2);
    const byId = Object.fromEntries(result.verification.map((item: any) => [item.id, item]));
    expect(byId[401]).toMatchObject({ verified: true, status: "verified" });
    expect(byId[402]).toMatchObject({ verified: false, status: "failed" });
    expect(result.summary.verified).toBe(1);
    expect(result.summary.verifyFailures).toBe(1);
    expect(digestCount).toBe(1);
  });

  it("uses single-flight digest refresh across concurrent writes", async () => {
    const targets = [
      { id: 501, serialNumber: "SF-ONE", projectCode: "DUMBCBB23165", sourceRow: 1, reportRow: 1, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" },
      { id: 502, serialNumber: "SF-TWO", projectCode: "DUMBCBB23165", sourceRow: 2, reportRow: 2, expectedCurrentValue: "2025-07-28", targetValue: "2025-09-26" }
    ];

    const readState = { 501: 0, 502: 0 };
    const writeState = { 501: 0, 502: 0 };
    let digestCount = 0;
    const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
      const method = (init?.method || "GET").toUpperCase();
      if (String(url).includes("/_api/contextinfo")) {
        digestCount += 1;
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: { get: () => null },
          json: async () => ({}),
          text: async () => JSON.stringify({ d: { GetContextWebInformation: { FormDigestValue: "digest-single" } } })
        };
      }

      const id = toId(url);
      if (method === "GET") {
        const current = readState[id] || 0;
        readState[id] = current + 1;
        if (id === 501) return okJson(200, { Id: 501, SerialNumberNormalized: "SF-ONE", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"501\"" });
        return okJson(200, { Id: 502, SerialNumberNormalized: "SF-TWO", SupportEndAt: "2025-07-28", "@odata.etag": "W/\"502\"" });
      }
      if (method === "POST") {
        writeState[id] = (writeState[id] || 0) + 1;
        if (writeState[id] === 1) {
          return {
            ok: false,
            status: 403,
            statusText: "Forbidden",
            headers: { get: () => null },
            json: async () => ({}),
            text: async () => "forbidden"
          };
        }
        return okJson(204, {});
      }
      return okJson(204, {});
    });

    const result = await fix.fixProjectDeviceSupportEndDate20260908({
      apply: true,
      confirmationCode: fix.APPLY_CONFIRMATION_CODE,
      targets,
      fetchImpl,
      logger: makeLogger(),
      downloadCsv: false,
      concurrency: 2
    });

    expect(result.summary.attemptedWrites).toBe(2);
    expect(digestCount).toBe(2);
    expect(result.writes.every((item: any) => item.status === "updated")).toBe(true);
  });
});
