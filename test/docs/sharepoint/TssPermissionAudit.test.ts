// eslint-disable-next-line @typescript-eslint/no-var-requires
const audit = require("../../../.docs/knowledge/sharepoint/ADM/permission/audit-tss-permissions.js");

function jsonResponse(value: unknown, status = 200, statusText = "OK") {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: async () => JSON.stringify(value),
  };
}

const baselinePermissionSets = () => Object.keys(audit.EXPECTED_PERMISSION_SETS)
  .map((PermissionSetCode, index) => ({ Id: index + 1, PermissionSetCode, Title: PermissionSetCode }));

const baselineActions = () => audit.REQUIRED_ACTIONS
  .map((ActionCode: string, index: number) => ({ Id: index + 1, ActionCode, Title: ActionCode }));

const baselineMappings = () => {
  const actionIdByCode: Record<string, number> = {};
  baselineActions().forEach((item: any) => { actionIdByCode[item.ActionCode] = item.Id; });
  const setIdByCode: Record<string, number> = {};
  baselinePermissionSets().forEach((item) => { setIdByCode[item.PermissionSetCode] = item.Id; });
  let id = 1;
  return Object.entries(audit.EXPECTED_PERMISSION_SETS).flatMap(([setCode, actionCodes]) =>
    (actionCodes as string[]).map((actionCode) => ({
      Id: id++,
      PermissionSetId: { Id: setIdByCode[setCode], PermissionSetCode: setCode, Title: setCode },
      PermissionActionId: { Id: actionIdByCode[actionCode], ActionCode: actionCode, Title: actionCode },
    }))
  );
};

describe("TSS full-site permission audit contract", () => {
  it("defines every action category and every baseline Permission Set", () => {
    expect(audit.ALLOWED_CATEGORIES).toEqual(["ADM", "MDM", "SLA", "FRM", "TKT", "INT", "REP", "RMA"]);
    expect(Object.keys(audit.EXPECTED_PERMISSION_SETS)).toEqual([
      "ADM_SYS_ADMIN", "ADM_COORDINATOR", "ADM_TEAM_LEAD",
      "TKT_DISPATCHER", "TKT_TEAM_LEAD", "TKT_SUPPORT_ENGINEER",
      "MDM_PROJECT_OWNER", "MDM_Support_Engineer", "INT_PROCESSOR", "REP_LEADERSHIP_VIEWER",
    ]);
    expect(audit.REQUIRED_ACTIONS.length).toBe(81);
    expect(new Set(audit.REQUIRED_ACTIONS).size).toBe(81);
    expect(audit.REQUIRED_ACTIONS).toEqual(expect.arrayContaining([
      "rma.read", "rma.create", "rma.update", "rma.transition",
      "rma.assign", "rma.cancel", "rma.reopen", "rma.correct",
    ]));
  });

  it("normalizes optional emails and defaults download to true", () => {
    expect(audit.normalizeOptions({
      userEmails: [" User@CTIN.vn ", "user@ctin.vn", "", 12],
    })).toEqual({ siteUrl: audit.SITE_URL, userEmails: ["user@ctin.vn"], download: true });
    expect(audit.normalizeOptions({ download: false })).toEqual({ siteUrl: audit.SITE_URL, userEmails: [], download: false });
    expect(audit.normalizeOptions({ download: "false" })).toEqual({ siteUrl: audit.SITE_URL, userEmails: [], download: true });
    expect(audit.normalizeOptions()).toEqual({ siteUrl: audit.SITE_URL, userEmails: [], download: true });
  });

  it("accepts a full custom SharePoint site URL and removes trailing slashes", () => {
    expect(audit.normalizeOptions({ siteUrl: " https://ctinhn.sharepoint.com/sites/TestSite/ " }).siteUrl)
      .toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    expect(() => audit.normalizeOptions({ siteUrl: "TestSite" }))
      .toThrow("siteUrl must be a full HTTPS SharePoint site URL");
  });
});

describe("TSS Data Scope validation", () => {
  it("accepts valid keyed and unkeyed scopes", () => {
    expect(audit.validateDataScope('{"scopeType":"Project","keys":[" P1 ","p1","P2"]}'))
      .toMatchObject({ valid: true, normalized: { scopeType: "Project", keys: ["P1", "P2"] } });
    expect(audit.validateDataScope('{"scopeType":"All"}'))
      .toMatchObject({ valid: true, normalized: { scopeType: "All" } });
  });

  it("rejects missing keyed values and unexpected unkeyed values", () => {
    expect(audit.validateDataScope('{"scopeType":"Customer","keys":[]}'))
      .toMatchObject({ valid: false, code: "MISSING_KEYS" });
    expect(audit.validateDataScope('{"scopeType":"Own","keys":["x"]}'))
      .toMatchObject({ valid: false, code: "UNEXPECTED_KEYS" });
  });

  it("normalizes a SharePoint rich-text JSON wrapper with a warning", () => {
    expect(audit.validateDataScope('<div>{&quot;scopeType&quot;:&quot;All&quot;}</div>'))
      .toMatchObject({ valid: true, normalizedFromRichText: true, normalized: { scopeType: "All" } });
  });
});

describe("TSS catalog and Permission Set audits", () => {
  it("fails a missing action in a non-MDM category and warns on a custom action", () => {
    const withoutReportExport = audit.REQUIRED_ACTIONS.filter((code: string) => code !== "report.export");
    const catalog = audit.buildCatalogAudit([
      ...withoutReportExport.map((ActionCode: string, index: number) => ({ Id: index + 1, ActionCode })),
      { Id: 999, ActionCode: "custom.experimental.flag" },
    ]);
    expect(catalog.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "fail", code: "TSS_ACTION_MISSING", actionCode: "report.export" }),
      expect.objectContaining({ severity: "warning", code: "TSS_ACTION_CUSTOM", actionCode: "custom.experimental.flag" }),
    ]));
  });

  it("passes the full catalog and mappings for all 10 sets", () => {
    const catalog = audit.buildCatalogAudit(baselineActions());
    expect(catalog.findings).toEqual([]);
    const result = audit.buildPermissionSetAudit(baselinePermissionSets(), baselineMappings());
    expect(result.findings).toEqual([]);
    expect(result.byCode.TKT_SUPPORT_ENGINEER.actionCodes).toEqual(expect.arrayContaining([
      "mdm.project.manage", "mdm.device.manage", "mdm.serial.search", "mdm.serial.replace", "ticket.create", "rma.create",
    ]));
    expect(result.byCode.TKT_TEAM_LEAD.actionCodes).toContain("mdm.project.manage");
    expect(result.byCode.MDM_Support_Engineer.actionCodes).toEqual(expect.arrayContaining([
      "mdm.import.execute", "intake.read", "rma.read",
    ]));
  });

  it("warns on a live Permission Set outside the 10-set baseline instead of ignoring it", () => {
    const result = audit.buildPermissionSetAudit(
      [{ Id: 50, PermissionSetCode: "CUSTOM_ROLE" }],
      [{ Id: 1, PermissionSetId: { Id: 50, PermissionSetCode: "CUSTOM_ROLE" }, PermissionActionId: { Id: 1, ActionCode: "ticket.read" } }]
    );
    expect(result.findings.some((item: any) => item.code === "TSS_PERMISSION_SET_CUSTOM" && item.permissionSetCode === "CUSTOM_ROLE")).toBe(true);
  });

  it("fails when a baseline set is missing part of its full expected action list", () => {
    const mappings = baselineMappings().filter((item: any) => !(
      item.PermissionSetId.PermissionSetCode === "REP_LEADERSHIP_VIEWER" &&
      item.PermissionActionId.ActionCode === "report.kpi.view"
    ));
    const result = audit.buildPermissionSetAudit(baselinePermissionSets(), mappings);
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "fail", code: "TSS_PERMISSION_MAPPING_MISSING", permissionSetCode: "REP_LEADERSHIP_VIEWER", actionCode: "report.kpi.view" }),
    ]));
  });

  it("warns on a custom mapping added to a baseline set", () => {
    const mappings: any[] = baselineMappings();
    mappings.push({
      Id: 9999,
      PermissionSetId: { Id: 2, PermissionSetCode: "ADM_COORDINATOR" },
      PermissionActionId: { Id: 9999, ActionCode: "report.export" },
    });
    const result = audit.buildPermissionSetAudit(baselinePermissionSets(), mappings);
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "warning", code: "TSS_PERMISSION_MAPPING_CUSTOM", permissionSetCode: "ADM_COORDINATOR", actionCode: "report.export" }),
    ]));
  });
});

describe("TSS Assignment and effective principal audits", () => {
  it("validates every active Assignment regardless of category, not just a module subset", () => {
    const result = audit.buildAssignmentAudit({
      assignments: [{
        Id: 5, PrincipalKey: "", PrincipalType: "User", IsActive: true,
        PermissionSetId: { Id: 20, PermissionSetCode: "REP_LEADERSHIP_VIEWER" },
        DataScopeJson: '{"scopeType":"All"}',
      }],
      permissionSetsById: { 20: { id: 20, code: "REP_LEADERSHIP_VIEWER", actionCodes: ["report.view"] } },
      teams: [], teamMembers: [],
    });
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "fail", code: "TSS_ASSIGNMENT_PRINCIPAL_MISSING", itemId: 5 }),
    ]));
  });

  it("fails invalid scope and inactive SupportTeam references", () => {
    const result = audit.buildAssignmentAudit({
      assignments: [{
        Id: 7, PrincipalKey: "TEAM-NORTH", PrincipalType: "SupportTeam", IsActive: true,
        PermissionSetId: { Id: 10, PermissionSetCode: "TKT_SUPPORT_ENGINEER" },
        DataScopeJson: '{"scopeType":"Project","keys":[]}',
      }],
      permissionSetsById: { 10: { id: 10, code: "TKT_SUPPORT_ENGINEER", actionCodes: ["mdm.device.view"] } },
      teams: [{ Id: 30, TeamCode: "TEAM-NORTH", TeamName: "Miền Bắc", IsActive: false }],
      teamMembers: [],
    });
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "fail", code: "TSS_ASSIGNMENT_SCOPE_INVALID", itemId: 7 }),
      expect.objectContaining({ severity: "fail", code: "TSS_SUPPORT_TEAM_INACTIVE", principalKey: "team-north" }),
    ]));
  });

  it("unions granted actions from Assignments in two different categories for the same user", () => {
    const permissionSetAudit = audit.buildPermissionSetAudit(baselinePermissionSets(), baselineMappings());
    const teamPrincipals = audit.resolveSupportTeamPrincipals([], []);
    const assignmentAudit = audit.buildAssignmentAudit({
      assignments: [
        {
          Id: 1, PrincipalKey: "lead@ctin.vn", PrincipalType: "User", IsActive: true,
          PermissionSetId: { Id: 2, PermissionSetCode: "ADM_COORDINATOR" }, DataScopeJson: '{"scopeType":"All"}',
        },
        {
          Id: 2, PrincipalKey: "lead@ctin.vn", PrincipalType: "User", IsActive: true,
          PermissionSetId: { Id: 5, PermissionSetCode: "TKT_TEAM_LEAD" }, DataScopeJson: '{"scopeType":"All"}',
        },
      ],
      permissionSetsById: permissionSetAudit.byId,
      teams: [], teamMembers: [],
    });
    const result = audit.evaluatePrincipalPermissions({
      assignments: assignmentAudit.relevantAssignments,
      permissionSetsById: permissionSetAudit.byId,
      supportTeamPrincipals: teamPrincipals,
      userEmails: [],
    });
    const principal = result.principals.find((item: any) => item.principalKey === "lead@ctin.vn");
    expect(principal.grantedActions).toEqual(expect.arrayContaining(["adm.team.manage", "ticket.assign"]));
    expect(principal.missingActions).toEqual([]);
  });

  it("marks M365Group assignments as indeterminate", () => {
    const result = audit.buildAssignmentAudit({
      assignments: [{
        Id: 9, PrincipalKey: "group-object-id", PrincipalType: "M365Group", IsActive: true,
        PermissionSetId: { Id: 3, PermissionSetCode: "TKT_SUPPORT_ENGINEER" }, DataScopeJson: '{"scopeType":"All"}',
      }],
      permissionSetsById: { 3: { id: 3, code: "TKT_SUPPORT_ENGINEER", actionCodes: ["mdm.device.view"] } },
      teams: [], teamMembers: [],
    });
    expect(result.m365Groups[0]).toMatchObject({ principalKey: "group-object-id", decision: "indeterminate" });
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "warning", code: "TSS_M365_GROUP_INDETERMINATE" }),
    ]));
  });
});

describe("TSS audit report", () => {
  it("uses Fail, Warning, then Pass status precedence", () => {
    expect(audit.buildAuditReport({ findings: [] }).summary.status).toBe("PASS");
    expect(audit.buildAuditReport({ findings: [{ severity: "warning", code: "W", message: "warning" }] }).summary.status).toBe("WARNING");
    expect(audit.buildAuditReport({ findings: [
      { severity: "warning", code: "W", message: "warning" },
      { severity: "fail", code: "F", message: "fail" },
    ] }).summary.status).toBe("FAIL");
  });

  it("groups findings by category for the console breakdown table", () => {
    const groups = audit.groupFindingsByCategory([
      { severity: "fail", code: "TSS_ACTION_MISSING", actionCode: "report.export" },
      { severity: "warning", code: "TSS_ACTION_CUSTOM", actionCode: "adm.custom.thing" },
      { severity: "fail", code: "TSS_ACTION_MISSING", actionCode: "rma.read" },
      { severity: "fail", code: "TSS_PERMISSION_SET_MISSING", permissionSetCode: "ADM_SYS_ADMIN" },
    ]);
    expect(groups).toEqual(expect.arrayContaining([
      expect.objectContaining({ category: "REP", fail: 1 }),
      expect.objectContaining({ category: "ADM", warning: 1 }),
      expect.objectContaining({ category: "RMA", fail: 1 }),
      expect.objectContaining({ category: "SET:ADM_SYS_ADMIN", fail: 1 }),
    ]));
  });

  it("downloads the same report as JSON only when download is truthy", () => {
    const originalBlob = (global as any).Blob;
    const originalDocument = (global as any).document;
    const originalUrl = (global as any).URL;
    let serialized = "";
    let clicked = false;
    class FakeBlob {
      public constructor(parts: string[]) { serialized = parts.join(""); }
    }
    (global as any).Blob = FakeBlob;
    (global as any).URL = { createObjectURL: () => "blob:audit", revokeObjectURL: jest.fn() };
    (global as any).document = {
      body: { appendChild: jest.fn(), removeChild: jest.fn() },
      createElement: () => ({ click: () => { clicked = true; }, set href(_value: string) {}, set download(_value: string) {} }),
    };
    const report = audit.buildAuditReport({ findings: [] });
    audit.downloadAuditReport(report);
    expect(clicked).toBe(true);
    expect(JSON.parse(serialized)).toEqual(report);
    (global as any).Blob = originalBlob;
    (global as any).document = originalDocument;
    (global as any).URL = originalUrl;
  });
});

describe("TSS SharePoint audit transport", () => {
  const requiredFields: Record<string, string[]> = {
    TSS_PermissionActions: ["Title", "ActionCode"],
    TSS_PermissionSets: ["Title", "PermissionSetCode", "Description"],
    TSS_PermissionSetActions: ["PermissionSetId", "PermissionActionId"],
    TSS_PermissionAssignments: ["Title", "PrincipalKey", "PrincipalType", "PermissionSetId", "DataScopeJson", "IsActive"],
    TSS_SupportTeams: ["Title", "TeamCode", "TeamName", "IsActive"],
    TSS_TeamMembers: ["Title", "TeamId", "EmployeeId", "MemberRole"],
  };

  function listTitleFromUrl(url: string): string | undefined {
    return Object.keys(requiredFields).find((title) => url.includes(`getByTitle('${title}')`));
  }

  it("reads all pages using GET only, never requests a digest, and downloads by default", async () => {
    const originalFetch = global.fetch;
    const mappings = baselineMappings();
    const fetchImpl = jest.fn(async (url: string, _init?: RequestInit) => {
      const title = listTitleFromUrl(url);
      if (url.includes("continuation-page")) return jsonResponse({ value: mappings.slice(2) });
      if (url.includes("/fields")) return jsonResponse({ value: ["ID"].concat(requiredFields[title || ""] || []).map((InternalName) => ({ InternalName })) });
      if (title === "TSS_PermissionActions") return jsonResponse({ value: baselineActions() });
      if (title === "TSS_PermissionSets") return jsonResponse({ value: baselinePermissionSets() });
      if (title === "TSS_PermissionSetActions") return jsonResponse({ value: mappings.slice(0, 2), "@odata.nextLink": "https://ctinhn.sharepoint.com/continuation-page" });
      return jsonResponse({ value: [] });
    });
    global.fetch = fetchImpl as unknown as typeof global.fetch;
    const consoleSpies = ["log", "table", "group", "groupCollapsed", "groupEnd", "warn", "error"]
      .map((method) => jest.spyOn(console as any, method).mockImplementation(() => undefined));

    let downloadCalled = false;
    (global as any).Blob = class { public constructor() { /* noop */ } };
    (global as any).URL = { createObjectURL: () => "blob:audit", revokeObjectURL: jest.fn() };
    (global as any).document = {
      body: { appendChild: jest.fn(), removeChild: jest.fn() },
      createElement: () => ({ click: () => { downloadCalled = true; }, set href(_value: string) {}, set download(_value: string) {} }),
    };

    const result = await audit.auditTssPermissions();
    expect(result.metadata).toMatchObject({ readOnly: true, complete: true });
    // No live Assignments in this fixture, so every baseline Permission Set
    // is legitimately flagged TSS_PERMISSION_SET_UNASSIGNED (warning) -- the
    // catalog/mapping data itself is still fully consistent.
    expect(result.summary.failCount).toBe(0);
    expect(downloadCalled).toBe(true);
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("contextinfo"))).toBe(false);
    expect(fetchImpl.mock.calls.every(([, init]) => !init || !init.method || init.method === "GET")).toBe(true);
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("continuation-page"))).toBe(true);

    consoleSpies.forEach((spy) => spy.mockRestore());
    global.fetch = originalFetch;
  });

  it("uses the siteUrl option for every relative audit request and report metadata", async () => {
    const originalFetch = global.fetch;
    const testSiteUrl = "https://ctinhn.sharepoint.com/sites/TestSite";
    const fetchedUrls: string[] = [];
    const mappings = baselineMappings();
    global.fetch = jest.fn(async (url: string) => {
      fetchedUrls.push(url);
      const title = listTitleFromUrl(url);
      if (url.includes("/fields")) {
        return jsonResponse({ value: ["ID"].concat(requiredFields[title || ""] || []).map((InternalName) => ({ InternalName })) });
      }
      if (title === "TSS_PermissionActions") return jsonResponse({ value: baselineActions() });
      if (title === "TSS_PermissionSets") return jsonResponse({ value: baselinePermissionSets() });
      if (title === "TSS_PermissionSetActions") return jsonResponse({ value: mappings });
      return jsonResponse({ value: [] });
    }) as unknown as typeof global.fetch;
    const consoleSpies = ["log", "table", "warn", "error"]
      .map((method) => jest.spyOn(console as any, method).mockImplementation(() => undefined));

    const result = await audit.auditTssPermissions({ siteUrl: `${testSiteUrl}/`, download: false });

    expect(result.metadata.siteUrl).toBe(testSiteUrl);
    expect(fetchedUrls.length).toBeGreaterThan(0);
    expect(fetchedUrls.every((url) => url.startsWith(`${testSiteUrl}/_api/web/`))).toBe(true);

    consoleSpies.forEach((spy) => spy.mockRestore());
    global.fetch = originalFetch;
  });

  it("detects a repeated continuation URL", async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async () => jsonResponse({
      value: [],
      "@odata.nextLink": "https://ctinhn.sharepoint.com/repeated-page",
    })) as unknown as typeof global.fetch;
    await expect(audit.getAllListItems("TSS_PermissionActions", "Id", "", ""))
      .rejects.toThrow("PAGING_CONTINUATION_LOOP");
    global.fetch = originalFetch;
  });

  it("attaches an incomplete partial report to fatal preflight errors", async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async () => jsonResponse({ error: "denied" }, 403, "Forbidden")) as unknown as typeof global.fetch;
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(audit.auditTssPermissions()).rejects.toMatchObject({
      message: expect.stringContaining("TSS_PERMISSION_AUDIT_PREFLIGHT_FAILED"),
      report: expect.objectContaining({ metadata: expect.objectContaining({ readOnly: true, complete: false }) }),
    });
    errorSpy.mockRestore();
    global.fetch = originalFetch;
  });
});
