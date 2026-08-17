// eslint-disable-next-line @typescript-eslint/no-var-requires
const audit = require("../../../../.docs/knowledge/sharepoint/MDM/permission/audit-mdm-permissions.js");

function jsonResponse(value: unknown, status = 200, statusText = "OK") {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: async () => JSON.stringify(value),
  };
}

const baselinePermissionSets = () => Object.keys(audit.EXPECTED_MDM_PERMISSION_SETS)
  .map((PermissionSetCode, index) => ({ Id: index + 1, PermissionSetCode, Title: PermissionSetCode }));

const baselineActions = () => audit.REQUIRED_MDM_ACTIONS
  .map((ActionCode: string, index: number) => ({ Id: index + 1, ActionCode, Title: ActionCode }));

const baselineMappings = () => {
  const actionIdByCode: Record<string, number> = {};
  baselineActions().forEach((item: any) => { actionIdByCode[item.ActionCode] = item.Id; });
  const setIdByCode: Record<string, number> = {};
  baselinePermissionSets().forEach((item) => { setIdByCode[item.PermissionSetCode] = item.Id; });
  let id = 1;
  return Object.entries(audit.EXPECTED_MDM_PERMISSION_SETS).flatMap(([setCode, actionCodes]) =>
    (actionCodes as string[]).map((actionCode) => ({
      Id: id++,
      PermissionSetId: { Id: setIdByCode[setCode], PermissionSetCode: setCode, Title: setCode },
      PermissionActionId: { Id: actionIdByCode[actionCode], ActionCode: actionCode, Title: actionCode },
    }))
  );
};

describe("MDM permission audit contract", () => {
  it("defines the exact nine MDM actions and five actor baselines", () => {
    expect(audit.REQUIRED_MDM_ACTIONS).toEqual([
      "mdm.customer.view", "mdm.customer.manage",
      "mdm.project.view", "mdm.project.manage",
      "mdm.device.view", "mdm.device.manage",
      "mdm.serial.search", "mdm.serial.replace",
      "mdm.import.execute",
    ]);
    expect(Object.keys(audit.EXPECTED_MDM_PERMISSION_SETS)).toEqual([
      "TKT_DISPATCHER", "TKT_TEAM_LEAD", "TKT_SUPPORT_ENGINEER",
      "MDM_PROJECT_OWNER", "INT_PROCESSOR",
    ]);
  });

  it("normalizes optional emails and enables download only for true", () => {
    expect(audit.normalizeOptions({
      userEmails: [" User@CTIN.vn ", "user@ctin.vn", "", 12],
      download: "true",
    })).toEqual({ userEmails: ["user@ctin.vn"], download: false });
    expect(audit.normalizeOptions({ download: true })).toEqual({ userEmails: [], download: true });
  });
});

describe("MDM Data Scope validation", () => {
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

describe("MDM catalog and Permission Set audits", () => {
  it("fails missing required rights and only warns about extra MDM rights", () => {
    const result = audit.buildCatalogAudit([
      ...baselineActions().slice(1),
      { Id: 99, ActionCode: "mdm.custom.view" },
      { Id: 100, ActionCode: "ticket.read" },
    ]);
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "fail", code: "MDM_ACTION_MISSING", actionCode: "mdm.customer.view" }),
      expect.objectContaining({ severity: "warning", code: "MDM_ACTION_CUSTOM", actionCode: "mdm.custom.view" }),
    ]));
    expect(result.findings.some((item: any) => item.actionCode === "ticket.read")).toBe(false);
  });

  it("passes the minimum mappings and ignores cross-module mappings", () => {
    const sets = baselinePermissionSets();
    const mappings: any[] = baselineMappings();
    mappings.push({
      Id: 999,
      PermissionSetId: { Id: 2, PermissionSetCode: "TKT_TEAM_LEAD" },
      PermissionActionId: { Id: 999, ActionCode: "ticket.read" },
    });
    const result = audit.buildPermissionSetAudit(sets, mappings);
    expect(result.findings.some((item: any) => item.severity === "fail")).toBe(false);
    expect(result.findings.some((item: any) => item.actionCode === "ticket.read")).toBe(false);
    expect(result.byCode.TKT_SUPPORT_ENGINEER.actionCodes).toEqual(expect.arrayContaining([
      "mdm.device.manage", "mdm.serial.search", "mdm.serial.replace",
    ]));
  });

  it("fails a missing baseline mapping and warns about a custom MDM mapping", () => {
    const mappings: any[] = baselineMappings().filter((item: any) => !(
      item.PermissionSetId.PermissionSetCode === "TKT_TEAM_LEAD" &&
      item.PermissionActionId.ActionCode === "mdm.device.view"
    ));
    mappings.push({
      Id: 1000,
      PermissionSetId: { Id: 2, PermissionSetCode: "TKT_TEAM_LEAD" },
      PermissionActionId: { Id: 1000, ActionCode: "mdm.custom.view" },
    });
    const result = audit.buildPermissionSetAudit(baselinePermissionSets(), mappings);
    expect(result.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ severity: "fail", code: "MDM_PERMISSION_MAPPING_MISSING", permissionSetCode: "TKT_TEAM_LEAD", actionCode: "mdm.device.view" }),
      expect.objectContaining({ severity: "warning", code: "MDM_PERMISSION_MAPPING_CUSTOM", actionCode: "mdm.custom.view" }),
    ]));
  });
});

describe("MDM Assignment and effective principal audits", () => {
  it("does not false-fail a defective non-MDM assignment", () => {
    const result = audit.buildAssignmentAudit({
      assignments: [{
        Id: 1, PrincipalKey: "", PrincipalType: "User", IsActive: true,
        PermissionSetId: { Id: 20, PermissionSetCode: "REP_LEADERSHIP_VIEWER" }, DataScopeJson: "bad",
      }],
      permissionSetsById: { 20: { id: 20, code: "REP_LEADERSHIP_VIEWER", actionCodes: ["report.view"] } },
      teams: [],
      teamMembers: [],
    });
    expect(result.findings.some((item: any) => item.severity === "fail")).toBe(false);
    expect(result.counts.outOfScopeActive).toBe(1);
  });

  it("fails invalid MDM scope and inactive SupportTeam references", () => {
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
      expect.objectContaining({ severity: "fail", code: "MDM_ASSIGNMENT_SCOPE_INVALID", itemId: 7 }),
      expect.objectContaining({ severity: "fail", code: "MDM_SUPPORT_TEAM_INACTIVE", principalKey: "team-north" }),
    ]));
  });

  it("combines direct and SupportTeam actions for the same user", () => {
    const permissionSetAudit = audit.buildPermissionSetAudit(baselinePermissionSets(), baselineMappings());
    const teamPrincipals = audit.resolveSupportTeamPrincipals(
      [{ Id: 30, TeamCode: "TEAM-NORTH", IsActive: true }],
      [{ Id: 40, TeamId: { Id: 30 }, EmployeeId: { Id: 50, EMail: "engineer@ctin.vn" } }],
    );
    const assignmentAudit = audit.buildAssignmentAudit({
      assignments: [
        {
          Id: 1, PrincipalKey: "engineer@ctin.vn", PrincipalType: "User", IsActive: true,
          PermissionSetId: { Id: 2, PermissionSetCode: "TKT_TEAM_LEAD" }, DataScopeJson: '{"scopeType":"Region","keys":["North"]}',
        },
        {
          Id: 2, PrincipalKey: "TEAM-NORTH", PrincipalType: "SupportTeam", IsActive: true,
          PermissionSetId: { Id: 3, PermissionSetCode: "TKT_SUPPORT_ENGINEER" }, DataScopeJson: '{"scopeType":"All"}',
        },
      ],
      permissionSetsById: permissionSetAudit.byId,
      teams: [{ Id: 30, TeamCode: "TEAM-NORTH", IsActive: true }],
      teamMembers: [{ Id: 40, TeamId: { Id: 30 }, EmployeeId: { EMail: "engineer@ctin.vn" } }],
    });
    const result = audit.evaluatePrincipalPermissions({
      assignments: assignmentAudit.relevantAssignments,
      permissionSetsById: permissionSetAudit.byId,
      supportTeamPrincipals: teamPrincipals,
      userEmails: [],
    });
    expect(result.principals).toHaveLength(1);
    expect(result.principals[0]).toMatchObject({
      principalKey: "engineer@ctin.vn",
      missingActions: [],
      effectiveScope: { all: true },
    });
    expect(result.principals[0].grantedActions).toEqual(expect.arrayContaining([
      "mdm.customer.view", "mdm.device.manage", "mdm.serial.replace",
    ]));
    expect(result.principals[0].sourceAssignmentIds).toEqual([1, 2]);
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
      expect.objectContaining({ severity: "warning", code: "MDM_M365_GROUP_INDETERMINATE" }),
    ]));
  });
});

describe("MDM audit report", () => {
  it("uses Fail, Warning, then Pass status precedence", () => {
    expect(audit.buildAuditReport({ findings: [] }).summary.status).toBe("PASS");
    expect(audit.buildAuditReport({ findings: [{ severity: "warning", code: "W", message: "warning" }] }).summary.status).toBe("WARNING");
    expect(audit.buildAuditReport({ findings: [
      { severity: "warning", code: "W", message: "warning" },
      { severity: "fail", code: "F", message: "fail" },
    ] }).summary.status).toBe("FAIL");
  });

  it("downloads the same report as JSON only when requested", () => {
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

describe("MDM SharePoint audit transport", () => {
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

  it("accepts SharePoint system ID metadata, reads all pages using GET only, and never requests a digest", async () => {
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

    const result = await audit.auditMdmPermissions();
    expect(result.metadata).toMatchObject({ readOnly: true, complete: true });
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("contextinfo"))).toBe(false);
    expect(fetchImpl.mock.calls.every(([, init]) => !init || !init.method || init.method === "GET")).toBe(true);
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("continuation-page"))).toBe(true);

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
    await expect(audit.auditMdmPermissions()).rejects.toMatchObject({
      message: expect.stringContaining("MDM_PERMISSION_AUDIT_PREFLIGHT_FAILED"),
      report: expect.objectContaining({ metadata: expect.objectContaining({ readOnly: true, complete: false }) }),
    });
    errorSpy.mockRestore();
    global.fetch = originalFetch;
  });
});
