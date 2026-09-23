const migration = require("../../../.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js");

const RMA_ACTIONS = [
  "rma.read",
  "rma.create",
  "rma.update",
  "rma.transition",
  "rma.assign",
  "rma.cancel",
  "rma.reopen",
  "rma.correct"
];

const TICKET_COMMUNICATION_ACTIONS = [
  "ticket.communication.view",
  "ticket.communication.customer.send",
  "ticket.communication.vendor.send",
  "ticket.communication.vendor.open-case",
  "ticket.communication.retry",
  "ticket.communication.link-rma",
  "ticket.communication.configure-profile"
];

type AnyRecord = Record<string, any>;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const noSleep = async (): Promise<void> => undefined;

const makeDownloadWindow = () => {
  let downloadedBlob: any = null;
  const anchor = {
    href: "",
    download: "",
    style: {},
    click: jest.fn(),
    remove: jest.fn()
  };
  class JsonBlob {
    content: string;

    constructor(parts: any[]) {
      this.content = parts.join("");
    }
  }
  const urlImpl = {
    createObjectURL: jest.fn((blob: any) => {
      downloadedBlob = blob;
      return "blob:tss-permission-result";
    }),
    revokeObjectURL: jest.fn()
  };
  return {
    anchor,
    urlImpl,
    getDownloadedBlob: () => downloadedBlob,
    windowImpl: {
      document: {
        body: { appendChild: jest.fn() },
        createElement: jest.fn(() => anchor)
      },
      Blob: JsonBlob,
      URL: urlImpl,
      setTimeout: (callback: () => void) => callback()
    }
  };
};

const makeCurrentStateFromManifest = () => {
  const actions = migration.MANIFEST.actions.map((action: any, index: number) => ({
    id: index + 1,
    actionCode: action.code,
    title: action.title,
    description: action.description,
    category: action.category
  }));
  const permissionSets = migration.MANIFEST.permissionSets.map((set: any, index: number) => ({
    id: index + 101,
    permissionSetCode: set.code,
    title: set.title,
    description: set.description
  }));
  const actionIds = new Map(actions.map((action: any) => [action.actionCode, action.id]));
  const setIds = new Map(permissionSets.map((set: any) => [set.permissionSetCode, set.id]));
  const mappings = migration.MANIFEST.permissionSets.flatMap((set: any, setIndex: number) =>
    set.actions.map((actionCode: string, actionIndex: number) => ({
      id: 1000 + setIndex * 100 + actionIndex,
      permissionSetId: setIds.get(set.code),
      permissionSetCode: set.code,
      permissionActionId: actionIds.get(actionCode),
      actionCode
    }))
  );

  return { actions, permissionSets, mappings };
};

const makeMigrationClient = (state: AnyRecord) => ({
  getListFields: jest.fn(async (listTitle: string) => {
    if (listTitle === "TSS_PermissionActions") {
      return [{ internalName: "Title" }, { internalName: "ActionCode" }, { internalName: "Description" }, { internalName: "Category" }];
    }
    if (listTitle === "TSS_PermissionSets") {
      return [{ internalName: "Title" }, { internalName: "PermissionSetCode" }, { internalName: "Description" }];
    }
    return [{ internalName: "PermissionSetId" }, { internalName: "PermissionActionId" }];
  }),
  setSchemaInfo: jest.fn(),
  readActions: jest.fn(async () => clone(state.actions)),
  readPermissionSets: jest.fn(async () => clone(state.permissionSets)),
  readPermissionSetActions: jest.fn(async () => clone(state.mappings)),
  createItem: jest.fn(),
  updateItem: jest.fn()
});

const okJson = (body: any, headers: Record<string, string> = {}) => ({
  ok: true,
  status: 200,
  headers: { get: (name: string) => headers[name] || headers[name.toLowerCase()] || null },
  json: async () => body,
  text: async () => JSON.stringify(body)
});

const errorJson = (status: number, body: any, headers: Record<string, string> = {}) => ({
  ok: false,
  status,
  headers: { get: (name: string) => headers[name] || headers[name.toLowerCase()] || null },
  json: async () => body,
  text: async () => JSON.stringify(body)
});

describe("TSS permission migration manifest", () => {
  test("normalizes a full custom SharePoint site URL and rejects site names", () => {
    expect(migration.normalizeSiteUrl(" https://ctinhn.sharepoint.com/sites/TestSite/ "))
      .toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    expect(() => migration.normalizeSiteUrl("TestSite"))
      .toThrow("siteUrl must be a full HTTPS SharePoint site URL");
  });

  test("defines the REP action matrix, valid aliases, and canonical mappings", () => {
    const actionCodes = migration.MANIFEST.actions.map((action: any) => action.code);
    const setCodes = migration.MANIFEST.permissionSets.map((set: any) => set.code);
    const setCodeSet = new Set(setCodes);
    const actionCodeSet = new Set(actionCodes);

    expect(actionCodes).toHaveLength(90);
    expect(actionCodeSet.size).toBe(90);
    expect(setCodes).toEqual([
      "ADM_SYS_ADMIN",
      "ADM_COORDINATOR",
      "ADM_TEAM_LEAD",
      "TKT_DISPATCHER",
      "TKT_TEAM_LEAD",
      "TKT_SUPPORT_ENGINEER",
      "MDM_PROJECT_OWNER",
      "MDM_Support_Engineer",
      "INT_PROCESSOR",
      "REP_LEADERSHIP_VIEWER",
      "FRM_SYS_ADM"
    ]);
    expect(setCodeSet.size).toBe(11);
    expect(migration.MANIFEST.permissionSetAliases.every((alias: any) => setCodeSet.has(alias.canonical))).toBe(true);
    expect(
      migration.MANIFEST.permissionSets.every((set: any) =>
        set.actions.every((actionCode: string) => actionCodeSet.has(actionCode))
      )
    ).toBe(true);
    expect(migration.MANIFEST.permissionSets.reduce((total: number, set: any) => total + set.actions.length, 0)).toBe(
      306
    );
  });

  test("grants project management to ticket team leads and support engineers", () => {
    const actionsOf = (permissionSetCode: string): string[] =>
      migration.MANIFEST.permissionSets.find((set: any) => set.code === permissionSetCode)?.actions || [];

    expect(actionsOf("TKT_TEAM_LEAD")).toContain("mdm.project.manage");
    expect(actionsOf("TKT_SUPPORT_ENGINEER")).toContain("mdm.project.manage");
  });

  test("grants the approved RMA actions to the exact permission sets", () => {
    const actionsOf = (permissionSetCode: string): string[] =>
      migration.MANIFEST.permissionSets.find((set: any) => set.code === permissionSetCode)?.actions || [];

    expect(actionsOf("TKT_SUPPORT_ENGINEER")).toEqual(expect.arrayContaining([
      "rma.read", "rma.create", "rma.update", "rma.transition"
    ]));
    expect(actionsOf("TKT_TEAM_LEAD")).toEqual(expect.arrayContaining(RMA_ACTIONS));
    expect(actionsOf("TKT_DISPATCHER")).toEqual(expect.arrayContaining(["rma.read", "rma.assign"]));
    expect(actionsOf("MDM_PROJECT_OWNER")).toContain("rma.read");
    expect(actionsOf("MDM_Support_Engineer")).toContain("rma.read");
    expect(actionsOf("REP_LEADERSHIP_VIEWER")).toContain("rma.read");
    expect(actionsOf("ADM_SYS_ADMIN")).toEqual(expect.arrayContaining(RMA_ACTIONS));
    expect(actionsOf("ADM_COORDINATOR")).not.toContain("rma.read");
  });

  test("grants Communication actions only to the approved MVP permission sets", () => {
    const actionsOf = (permissionSetCode: string): string[] =>
      migration.MANIFEST.permissionSets.find((set: any) => set.code === permissionSetCode)?.actions || [];

    expect(actionsOf("ADM_SYS_ADMIN")).toEqual(expect.arrayContaining(TICKET_COMMUNICATION_ACTIONS));
    expect(actionsOf("TKT_TEAM_LEAD")).toEqual(expect.arrayContaining(TICKET_COMMUNICATION_ACTIONS.slice(0, 6)));
    expect(actionsOf("TKT_SUPPORT_ENGINEER")).toEqual(expect.arrayContaining(TICKET_COMMUNICATION_ACTIONS.slice(0, 6)));
    expect(actionsOf("TKT_DISPATCHER").filter((code) => code.startsWith("ticket.communication.")))
      .toEqual(["ticket.communication.view"]);
    expect(actionsOf("TKT_TEAM_LEAD")).not.toContain("ticket.communication.configure-profile");
    expect(actionsOf("TKT_SUPPORT_ENGINEER")).not.toContain("ticket.communication.configure-profile");
    expect(actionsOf("ADM_COORDINATOR")).not.toContain("ticket.communication.view");
  });

  test("grants ticket-channel management only to the approved permission sets", () => {
    const actionsOf = (permissionSetCode: string): string[] =>
      migration.MANIFEST.permissionSets.find((set: any) => set.code === permissionSetCode)?.actions || [];

    ["ADM_SYS_ADMIN", "TKT_DISPATCHER", "MDM_Support_Engineer"].forEach((code) => {
      expect(actionsOf(code)).toEqual(expect.arrayContaining([
        "mdm.ticket_channel.view",
        "mdm.ticket_channel.manage",
      ]));
    });
    expect(actionsOf("TKT_TEAM_LEAD")).toContain("mdm.ticket_channel.view");
    expect(actionsOf("TKT_TEAM_LEAD")).not.toContain("mdm.ticket_channel.manage");
    ["TKT_SUPPORT_ENGINEER", "INT_PROCESSOR", "MDM_PROJECT_OWNER"].forEach((code) => {
      expect(actionsOf(code)).not.toContain("mdm.ticket_channel.view");
      expect(actionsOf(code)).not.toContain("mdm.ticket_channel.manage");
    });
  });

  test("grants exactly the REP actions defined for each actor permission set", () => {
    expect(migration.MANIFEST.expectedRepActorMatrix).toEqual({
      ADM_SYS_ADMIN: [
        "report.view", "report.kpi.view", "report.drill_down", "report.sla_risk.view",
        "report.workload.view", "report.customer_project.view", "report.sla_timeline.view",
        "report.export", "report.saved_view.manage", "report.saved_view.share",
      ],
      TKT_TEAM_LEAD: [
        "report.view", "report.kpi.view", "report.drill_down", "report.sla_risk.view",
        "report.workload.view", "report.sla_timeline.view", "report.export",
        "report.saved_view.manage", "report.saved_view.share",
      ],
      TKT_DISPATCHER: [
        "report.view", "report.drill_down", "report.workload.view", "report.customer_project.view",
        "report.export", "report.saved_view.manage", "report.saved_view.share",
      ],
      TKT_SUPPORT_ENGINEER: ["report.view", "report.sla_risk.view", "report.saved_view.manage"],
      MDM_PROJECT_OWNER: ["report.view", "report.customer_project.view", "report.saved_view.manage"],
      REP_LEADERSHIP_VIEWER: [
        "report.view", "report.kpi.view", "report.customer_project.view", "report.sla_timeline.view",
        "report.export", "report.saved_view.manage",
      ],
    });
    expect(migration.MANIFEST.permissionSets.find((set: any) => set.code === "ADM_COORDINATOR").actions)
      .not.toContain("report.view");
    expect(migration.MANIFEST.permissionSets.find((set: any) => set.code === "ADM_TEAM_LEAD").actions)
      .toContain("report.view");
  });

  test("rejects duplicate action codes during manifest validation", () => {
    const manifest = clone(migration.MANIFEST);
    manifest.actions.push({ ...manifest.actions[0] });

    const result = migration.validateManifest(manifest);

    expect(result.valid).toBe(false);
    expect(result.errors.some((message: string) => message.includes("Duplicate action code"))).toBe(true);
  });
});

describe("TSS permission migration planner", () => {
  test("plans action and set creation for an empty current state without planning mappings without IDs", () => {
    const plan = migration.buildMigrationPlan(migration.MANIFEST, {
      actions: [],
      permissionSets: [],
      mappings: []
    });

    expect(plan.summary.actionsToCreate).toBe(90);
    expect(plan.summary.setsToCreate).toBe(11);
    expect(plan.summary.mappingsToCreate).toBe(0);
    expect(plan.warnings.some((message: string) => message.includes("Cannot create mapping"))).toBe(true);
  });

  test("plans all canonical mappings after actions and sets have IDs", () => {
    const state = makeCurrentStateFromManifest();
    state.mappings = [];

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(plan.summary.actionsToCreate).toBe(0);
    expect(plan.summary.setsToCreate).toBe(0);
    expect(plan.summary.mappingsToCreate).toBe(306);
  });

  test("plans zero writes for a current state that matches the manifest", () => {
    const state = makeCurrentStateFromManifest();

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(plan.summary.actionsToCreate).toBe(0);
    expect(plan.summary.actionsToUpdate).toBe(0);
    expect(plan.summary.setsToCreate).toBe(0);
    expect(plan.summary.setsToUpdate).toBe(0);
    expect(plan.summary.mappingsToCreate).toBe(0);
    expect(plan.summary.extraMappings).toBe(0);
  });

  test("preserves existing action titles while still planning metadata updates", () => {
    const state = makeCurrentStateFromManifest();
    state.actions[0].title = "Tiêu đề đã chuẩn hóa";
    state.actions[0].description = "Mô tả cũ";

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(plan.actionsToUpdate).toHaveLength(1);
    expect(plan.actionsToUpdate[0].changes).toEqual({
      Description: migration.MANIFEST.actions[0].description,
    });
    expect(plan.actionsToUpdate[0].changes).not.toHaveProperty("Title");
  });

  test("plans only a missing mapping when one canonical mapping is absent", () => {
    const state = makeCurrentStateFromManifest();
    const removed = state.mappings.shift();

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(plan.mappingsToCreate).toHaveLength(1);
    expect(plan.mappingsToCreate[0].permissionSetCode).toBe(removed.permissionSetCode);
    expect(plan.mappingsToCreate[0].actionCode).toBe(removed.actionCode);
  });

  test("creates alias mappings only when an alias permission set already exists", () => {
    const state = makeCurrentStateFromManifest();
    state.permissionSets.push({
      id: 999,
      permissionSetCode: "TL_L2",
      title: "Legacy TL L2",
      description: "Existing legacy set"
    });

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(plan.summary.aliasSetsDetected).toBe(1);
    const canonicalActionCount = migration.MANIFEST.permissionSets.find(
      (set: any) => set.code === "TKT_TEAM_LEAD"
    ).actions.length;
    expect(plan.mappingsToCreate.filter((mapping: any) => mapping.permissionSetCode === "TL_L2"))
      .toHaveLength(canonicalActionCount);
  });

  test("reports extra mappings without pruning them", () => {
    const state = makeCurrentStateFromManifest();
    state.mappings.push({
      id: 9999,
      permissionSetId: state.permissionSets[1].id,
      permissionSetCode: "TKT_DISPATCHER",
      permissionActionId: 99999,
      actionCode: "custom.legacy"
    });

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(plan.summary.extraMappings).toBe(1);
    expect(plan.extraMappings[0].actionCode).toBe("custom.legacy");
  });
});

describe("TSS permission SharePoint client", () => {
  test("reads paged actions by following nextLink", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        okJson({
          value: [{ Id: 1, ActionCode: "ticket.read", Title: "Read", Description: "Read tickets", Category: "TKT" }],
          "@odata.nextLink": "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat/_api/page-2"
        })
      )
      .mockResolvedValueOnce(
        okJson({
          value: [{ Id: 2, ActionCode: "ticket.create", Title: "Create", Description: "Create tickets", Category: "TKT" }]
        })
      );
    const client = migration.createSharePointClient({ fetchImpl, sleepImpl: noSleep });

    const rows = await client.readActions();

    expect(rows.map((row: any) => row.actionCode)).toEqual(["ticket.read", "ticket.create"]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0][0]).toContain("$top=2000");
  });

  test("preflight fails on a missing required field before writes are attempted", async () => {
    const client = {
      getListFields: jest.fn(async (listTitle: string) => {
        if (listTitle === "TSS_PermissionActions") {
          return [{ internalName: "Title" }, { internalName: "Description" }];
        }
        if (listTitle === "TSS_PermissionSets") {
          return [{ internalName: "Title" }, { internalName: "PermissionSetCode" }, { internalName: "Description" }];
        }
        return [{ internalName: "PermissionSetId" }, { internalName: "PermissionActionId" }];
      })
    };

    await expect(migration.preflightSharePointSchema(client)).rejects.toThrow("ActionCode");
  });

  test("preflight treats missing Category as an optional warning", async () => {
    const client = {
      getListFields: jest.fn(async (listTitle: string) => {
        if (listTitle === "TSS_PermissionActions") {
          return [{ internalName: "Title" }, { internalName: "ActionCode" }, { internalName: "Description" }];
        }
        if (listTitle === "TSS_PermissionSets") {
          return [{ internalName: "Title" }, { internalName: "PermissionSetCode" }, { internalName: "Description" }];
        }
        return [{ internalName: "PermissionSetId" }, { internalName: "PermissionActionId" }];
      })
    };

    const schema = await migration.preflightSharePointSchema(client);

    expect(schema.actionFields.hasCategory).toBe(false);
    expect(schema.warnings.some((message: string) => message.includes("Category"))).toBe(true);
  });

  test("preflight treats missing action Description as optional and omits it from create payloads", async () => {
    const client = {
      getListFields: jest.fn(async (listTitle: string) => {
        if (listTitle === "TSS_PermissionActions") {
          return [{ internalName: "Title" }, { internalName: "ActionCode" }, { internalName: "Category" }];
        }
        if (listTitle === "TSS_PermissionSets") {
          return [{ internalName: "Title" }, { internalName: "PermissionSetCode" }, { internalName: "Description" }];
        }
        return [{ internalName: "PermissionSetId" }, { internalName: "PermissionActionId" }];
      })
    };

    const schema = await migration.preflightSharePointSchema(client);
    const plan = migration.buildMigrationPlan(
      migration.MANIFEST,
      { actions: [], permissionSets: [], mappings: [] },
      schema
    );
    const createItem = jest.fn(async (_listTitle: string, _payload: AnyRecord) => ({ id: 1 }));
    const writeClient = {
      createItem,
      updateItem: jest.fn(),
      readActions: jest.fn(async () => []),
      readPermissionSets: jest.fn(async () => []),
      readPermissionSetActions: jest.fn(async () => [])
    };

    await migration.applyPlan(writeClient, { ...plan, setsToCreate: [], mappingsToCreate: [] });

    expect(schema.actionFields.hasDescription).toBe(false);
    expect(schema.warnings.some((message: string) => message.includes("Description"))).toBe(true);
    expect(createItem.mock.calls[0][1]).not.toHaveProperty("Description");
  });

  test("readActions omits optional action fields that are missing after preflight", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/fields")) {
        if (url.includes("TSS_PermissionActions")) {
          return okJson({ value: [{ InternalName: "Title" }, { InternalName: "ActionCode" }] });
        }
        if (url.includes("TSS_PermissionSets")) {
          return okJson({ value: [{ InternalName: "Title" }, { InternalName: "PermissionSetCode" }, { InternalName: "Description" }] });
        }
        return okJson({ value: [{ InternalName: "PermissionSetId" }, { InternalName: "PermissionActionId" }] });
      }
      return okJson({ value: [] });
    });
    const client = migration.createSharePointClient({ fetchImpl, sleepImpl: noSleep });

    await migration.preflightSharePointSchema(client);
    await client.readActions();

    const actionReadUrl = fetchImpl.mock.calls.map((call) => call[0]).find((url: string) => url.includes("TSS_PermissionActions") && url.includes("/items"));
    expect(actionReadUrl).toContain("$select=Id,Title,ActionCode");
    expect(actionReadUrl).not.toContain("Description");
    expect(actionReadUrl).not.toContain("Category");
  });

  test("retries 429 and 503 responses before succeeding", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(errorJson(429, { error: "slow down" }, { "retry-after": "0" }))
      .mockResolvedValueOnce(errorJson(503, { error: "busy" }))
      .mockResolvedValueOnce(okJson({ value: [] }));
    const client = migration.createSharePointClient({ fetchImpl, sleepImpl: noSleep });

    await client.readPermissionSets();

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  test("non-retry HTTP errors include status and URL", async () => {
    const fetchImpl = jest.fn().mockResolvedValue(errorJson(400, { error: "bad request" }));
    const client = migration.createSharePointClient({ fetchImpl, sleepImpl: noSleep });

    await expect(client.readActions()).rejects.toThrow(/400.*TSS_PermissionActions/);
  });
});

describe("TSS permission apply and run flow", () => {
  test("writes permission set action mappings with numeric lookup IDs", async () => {
    const client = {
      createItem: jest.fn(async () => ({ id: 1 })),
      updateItem: jest.fn(),
      readActions: jest.fn(async () => []),
      readPermissionSets: jest.fn(async () => [])
    };
    const plan: AnyRecord = {
      actionsToCreate: [],
      actionsToUpdate: [],
      setsToCreate: [],
      setsToUpdate: [],
      mappingsToCreate: [{ permissionSetId: 12, permissionActionId: 34, permissionSetCode: "TKT_DISPATCHER", actionCode: "ticket.read" }]
    };

    await migration.applyPlan(client, plan);

    expect(client.createItem).toHaveBeenCalledWith("TSS_PermissionSetActions", {
      PermissionSetIdId: 12,
      PermissionActionIdId: 34
    });
  });

  test("apply stops on the first failed write and reports completed counts", async () => {
    const client = {
      createItem: jest.fn().mockResolvedValueOnce({ id: 1 }).mockRejectedValueOnce(new Error("SharePoint write failed")),
      updateItem: jest.fn(),
      readActions: jest.fn(async () => []),
      readPermissionSets: jest.fn(async () => [])
    };
    const plan: AnyRecord = {
      actionsToCreate: [{ code: "ticket.read", title: "Read", description: "Read", category: "TKT" }],
      actionsToUpdate: [],
      setsToCreate: [{ code: "TKT_DISPATCHER", title: "Dispatcher", description: "Dispatcher" }],
      setsToUpdate: [],
      mappingsToCreate: []
    };

    const result = await migration.applyPlan(client, plan);

    expect(result.success).toBe(false);
    expect(result.completed.actionsCreated).toBe(1);
    expect(result.completed.setsCreated).toBe(0);
  });

  test("default migration run performs dry-run without writes", async () => {
    const download = makeDownloadWindow();
    const consoleImpl = { log: jest.fn(), warn: jest.fn(), table: jest.fn() };
    const fetchImpl = jest.fn(async (url: string, options: any) => {
      if (url.includes("/fields")) {
        if (url.includes("TSS_PermissionActions")) {
          return okJson({ value: [{ InternalName: "Title" }, { InternalName: "ActionCode" }, { InternalName: "Description" }, { InternalName: "Category" }] });
        }
        if (url.includes("TSS_PermissionSets")) {
          return okJson({ value: [{ InternalName: "Title" }, { InternalName: "PermissionSetCode" }, { InternalName: "Description" }] });
        }
        return okJson({ value: [{ InternalName: "PermissionSetId" }, { InternalName: "PermissionActionId" }] });
      }
      if (options?.method === "POST") {
        throw new Error("Dry-run should not write");
      }
      return okJson({ value: [] });
    });

    const result = await migration.migrateTssPermissions({
      fetchImpl,
      consoleImpl,
      windowImpl: download.windowImpl,
      nowImpl: () => new Date("2026-09-01T10:20:30.000Z")
    });

    expect(result.applied).toBe(false);
    expect(result.plan.summary.actionsToCreate).toBe(90);
    expect(download.anchor.download).toBe("tss-permission-migration-dry-run-20260901T102030Z.json");
    expect(JSON.parse(download.getDownloadedBlob().content)).toEqual(result);
    expect(download.urlImpl.revokeObjectURL).toHaveBeenCalledWith("blob:tss-permission-result");
  });

  test("uses the siteUrl option for every relative migration request and result metadata", async () => {
    const testSiteUrl = "https://ctinhn.sharepoint.com/sites/TestSite";
    const fetchedUrls: string[] = [];
    const fetchImpl = jest.fn(async (url: string, options: any) => {
      fetchedUrls.push(url);
      if (url.includes("/fields")) {
        if (url.includes("TSS_PermissionActions")) {
          return okJson({ value: [{ InternalName: "Title" }, { InternalName: "ActionCode" }, { InternalName: "Description" }, { InternalName: "Category" }] });
        }
        if (url.includes("TSS_PermissionSets")) {
          return okJson({ value: [{ InternalName: "Title" }, { InternalName: "PermissionSetCode" }, { InternalName: "Description" }] });
        }
        return okJson({ value: [{ InternalName: "PermissionSetId" }, { InternalName: "PermissionActionId" }] });
      }
      if (options?.method === "POST") throw new Error("Dry-run should not write");
      return okJson({ value: [] });
    });

    const result = await migration.migrateTssPermissions({
      siteUrl: `${testSiteUrl}/`,
      fetchImpl,
      download: false,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), table: jest.fn() }
    });

    expect(result).toMatchObject({ applied: false, siteUrl: testSiteUrl });
    expect(fetchedUrls.length).toBeGreaterThan(0);
    expect(fetchedUrls.every((url) => url.startsWith(`${testSiteUrl}/_api/`))).toBe(true);
  });

  test("successful apply downloads its verified JSON result", async () => {
    const state = makeCurrentStateFromManifest();
    const client = makeMigrationClient(state);
    const download = makeDownloadWindow();

    const result = await migration.migrateTssPermissions({
      apply: true,
      auditRepActors: false,
      client,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), table: jest.fn() },
      locationImpl: { origin: "https://ctinhn.sharepoint.com" },
      windowImpl: download.windowImpl,
      nowImpl: () => new Date("2026-09-01T10:20:31.000Z")
    });

    expect(result).toMatchObject({ applied: true, verificationComplete: true, reconciliationPending: false });
    expect(download.anchor.download).toBe("tss-permission-migration-apply-20260901T102031Z.json");
    expect(JSON.parse(download.getDownloadedBlob().content)).toEqual(result);
    expect(client.createItem).not.toHaveBeenCalled();
    expect(client.updateItem).not.toHaveBeenCalled();
  });

  test("can disable the automatic JSON result download", async () => {
    const download = makeDownloadWindow();

    await migration.migrateTssPermissions({
      auditRepActors: false,
      download: false,
      client: makeMigrationClient(makeCurrentStateFromManifest()),
      consoleImpl: { log: jest.fn(), warn: jest.fn(), table: jest.fn() },
      locationImpl: { origin: "https://ctinhn.sharepoint.com" },
      windowImpl: download.windowImpl
    });

    expect(download.urlImpl.createObjectURL).not.toHaveBeenCalled();
  });

  test("keeps the migration result when automatic JSON download fails", async () => {
    const consoleImpl = { log: jest.fn(), warn: jest.fn(), table: jest.fn() };

    const result = await migration.migrateTssPermissions({
      auditRepActors: false,
      client: makeMigrationClient(makeCurrentStateFromManifest()),
      consoleImpl,
      locationImpl: { origin: "https://ctinhn.sharepoint.com" },
      windowImpl: {}
    });

    expect(result).toMatchObject({ applied: false });
    expect(consoleImpl.warn).toHaveBeenCalledWith(expect.stringContaining("could not download JSON result automatically"));
  });

  test("successful apply verifies to zero intended writes", async () => {
    let state: AnyRecord = { actions: [], permissionSets: [], mappings: [] };
    const client = {
      createItem: jest.fn(async (listTitle: string, payload: any) => {
        if (listTitle === "TSS_PermissionActions") {
          state.actions.push({
            id: state.actions.length + 1,
            actionCode: payload.ActionCode,
            title: payload.Title,
            description: payload.Description,
            category: payload.Category
          } as never);
        }
        if (listTitle === "TSS_PermissionSets") {
          state.permissionSets.push({
            id: state.permissionSets.length + 101,
            permissionSetCode: payload.PermissionSetCode,
            title: payload.Title,
            description: payload.Description
          } as never);
        }
        if (listTitle === "TSS_PermissionSetActions") {
          const set = state.permissionSets.find((item: any) => item.id === payload.PermissionSetIdId) as any;
          const action = state.actions.find((item: any) => item.id === payload.PermissionActionIdId) as any;
          state.mappings.push({
            id: state.mappings.length + 1001,
            permissionSetId: payload.PermissionSetIdId,
            permissionSetCode: set.permissionSetCode,
            permissionActionId: payload.PermissionActionIdId,
            actionCode: action.actionCode
          } as never);
        }
        return { id: 1 };
      }),
      updateItem: jest.fn(),
      readActions: jest.fn(async () => state.actions),
      readPermissionSets: jest.fn(async () => state.permissionSets),
      readPermissionSetActions: jest.fn(async () => state.mappings)
    };

    const initialPlan = migration.buildMigrationPlan(migration.MANIFEST, state);
    const applyResult = await migration.applyPlan(client, initialPlan, { rereadState: true });
    const verificationPlan = migration.buildMigrationPlan(migration.MANIFEST, state);

    expect(applyResult.success).toBe(true);
    expect(verificationPlan.summary.actionsToCreate).toBe(0);
    expect(verificationPlan.summary.setsToCreate).toBe(0);
    expect(verificationPlan.summary.mappingsToCreate).toBe(0);
  });

  test("wrong browser origin opens the target site and stops", async () => {
    const openedUrls: string[] = [];
    const testSiteUrl = "https://ctinhn.sharepoint.com/sites/TestSite";

    await expect(
      migration.migrateTssPermissions({
        siteUrl: testSiteUrl,
        locationImpl: { origin: "https://example.com" },
        windowImpl: { open: (url: string) => openedUrls.push(url) },
        consoleImpl: { log: jest.fn(), warn: jest.fn(), table: jest.fn() }
      })
    ).resolves.toMatchObject({ applied: false, stopped: true, reason: "wrong-origin" });

    expect(openedUrls).toEqual([testSiteUrl]);
  });

  test("reset catalog requires explicit confirmation before any delete", async () => {
    const client = {
      getListFields: jest.fn(async (listTitle: string) => {
        if (listTitle === "TSS_PermissionActions") {
          return [{ internalName: "Title" }, { internalName: "ActionCode" }];
        }
        if (listTitle === "TSS_PermissionSets") {
          return [{ internalName: "Title" }, { internalName: "PermissionSetCode" }, { internalName: "Description" }];
        }
        return [{ internalName: "PermissionSetId" }, { internalName: "PermissionActionId" }];
      }),
      setSchemaInfo: jest.fn(),
      readActions: jest.fn(async () => [{ id: 1, actionCode: "ticket.read", title: "Read", description: "", category: "" }]),
      readPermissionSets: jest.fn(async () => [{ id: 6, permissionSetCode: "TKT_DISPATCHER", title: "Dispatcher", description: "" }]),
      readPermissionSetActions: jest.fn(async () => [{ id: 11, permissionSetId: 6, permissionSetCode: "TKT_DISPATCHER", permissionActionId: 1, actionCode: "ticket.read" }]),
      createItem: jest.fn(),
      updateItem: jest.fn(),
      deleteItem: jest.fn()
    };

    await expect(
      migration.migrateTssPermissions({
        apply: true,
        resetCatalog: true,
        client,
        consoleImpl: { log: jest.fn(), warn: jest.fn(), table: jest.fn() }
      })
    ).rejects.toThrow("DELETE_TSS_PERMISSION_CATALOG");

    expect(client.deleteItem).not.toHaveBeenCalled();
  });

  test("reset catalog deletes mappings before canonical sets and manifest actions", async () => {
    const operations: string[] = [];
    const state: AnyRecord = {
      actions: [{ id: 1, actionCode: "ticket.read", title: "Read", description: "", category: "" }],
      permissionSets: [{ id: 6, permissionSetCode: "TKT_DISPATCHER", title: "Dispatcher", description: "" }],
      mappings: [{ id: 11, permissionSetId: 6, permissionSetCode: "TKT_DISPATCHER", permissionActionId: 1, actionCode: "ticket.read" }]
    };
    const client = {
      getListFields: jest.fn(async (listTitle: string) => {
        if (listTitle === "TSS_PermissionActions") {
          return [{ internalName: "Title" }, { internalName: "ActionCode" }];
        }
        if (listTitle === "TSS_PermissionSets") {
          return [{ internalName: "Title" }, { internalName: "PermissionSetCode" }, { internalName: "Description" }];
        }
        return [{ internalName: "PermissionSetId" }, { internalName: "PermissionActionId" }];
      }),
      setSchemaInfo: jest.fn(),
      readActions: jest.fn(async () => state.actions),
      readPermissionSets: jest.fn(async () => state.permissionSets),
      readPermissionSetActions: jest.fn(async () => state.mappings),
      createItem: jest.fn(async (listTitle: string, payload: AnyRecord) => {
        operations.push(`create:${listTitle}`);
        if (listTitle === "TSS_PermissionActions") {
          state.actions.push({ id: state.actions.length + 100, actionCode: payload.ActionCode, title: payload.Title, description: payload.Description || "", category: payload.Category || "" });
        }
        if (listTitle === "TSS_PermissionSets") {
          state.permissionSets.push({ id: state.permissionSets.length + 200, permissionSetCode: payload.PermissionSetCode, title: payload.Title, description: payload.Description || "" });
        }
        return { id: 1 };
      }),
      updateItem: jest.fn(),
      deleteItem: jest.fn(async (listTitle: string, id: number) => {
        operations.push(`delete:${listTitle}:${id}`);
        if (listTitle === "TSS_PermissionSetActions") state.mappings = state.mappings.filter((item: AnyRecord) => item.id !== id);
        if (listTitle === "TSS_PermissionSets") state.permissionSets = state.permissionSets.filter((item: AnyRecord) => item.id !== id);
        if (listTitle === "TSS_PermissionActions") state.actions = state.actions.filter((item: AnyRecord) => item.id !== id);
      })
    };

    const result = await migration.migrateTssPermissions({
      apply: true,
      resetCatalog: true,
      confirmReset: "DELETE_TSS_PERMISSION_CATALOG",
      client,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), table: jest.fn() }
    });

    expect(result.resetResult.completed).toEqual({
      mappingsDeleted: 1,
      setsDeleted: 1,
      actionsDeleted: 1
    });
    expect(operations.slice(0, 3)).toEqual([
      "delete:TSS_PermissionSetActions:11",
      "delete:TSS_PermissionSets:6",
      "delete:TSS_PermissionActions:1"
    ]);
    expect(client.deleteItem).not.toHaveBeenCalledWith("TSS_PermissionAssignments", expect.any(Number));
  });
});
