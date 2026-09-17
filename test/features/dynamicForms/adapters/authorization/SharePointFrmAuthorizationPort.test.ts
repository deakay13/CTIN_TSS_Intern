import FrmRbacAuthorizationPort, {
  FRM_PERMISSION_TO_ACTION_CODE,
  type IFrmRbacAuthorizationDependencies,
} from "@features/supportRuntime/modules/FrmRbacAuthorizationPort";
import { FRM_PERMISSION_ACTION_CODES } from "@features/supportAccess/constants";

const evaluation = (
  decision: "granted" | "denied" | "indeterminate",
  issues: readonly unknown[] = [],
  scopeOverrides: Record<string, unknown> = {},
) => ({
  decision,
  effectiveScope: {
    isSystemAdmin: false,
    all: decision === "granted",
    keyedScopes: {},
    dynamicScopes: [],
    sources: [],
    issues,
    ...scopeOverrides,
  },
  sources: [],
  issues,
} as any);

const createDependencies = (
  evaluations: Record<string, unknown>,
): IFrmRbacAuthorizationDependencies => ({
  authorizationService: {
    evaluateActions: jest.fn().mockResolvedValue(evaluations),
  },
  teamMembershipProvider: {
    getActiveTeamsForUser: jest.fn().mockResolvedValue([
      {
        type: "SupportTeam",
        key: "TEAM_A",
        displayName: "Team A",
        status: "active",
      },
    ]),
  },
});

describe("FrmRbacAuthorizationPort", () => {
  let info: jest.SpyInstance;

  beforeEach(() => {
    info = jest.spyOn(console, "info").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(Object.entries(FRM_PERMISSION_TO_ACTION_CODE))(
    "does not let %s imply any other FRM permission",
    async (grantedPermission, grantedAction) => {
      const dependencies = createDependencies(Object.fromEntries(
        FRM_PERMISSION_ACTION_CODES.map((actionCode) => [
          actionCode,
          evaluation(actionCode === grantedAction ? "granted" : "denied"),
        ]),
      ));
      const port = new FrmRbacAuthorizationPort({} as any, dependencies);

      await port.load("isolated@ctin.vn");

      Object.keys(FRM_PERMISSION_TO_ACTION_CODE).forEach((permission) => {
        expect(port.can(permission as keyof typeof FRM_PERMISSION_TO_ACTION_CODE))
          .toBe(permission === grantedPermission);
      });
    },
  );

  it("maps explicit FRM action grants from the shared RBAC evaluator", async () => {
    const dependencies = createDependencies(
      Object.fromEntries(FRM_PERMISSION_ACTION_CODES.map((actionCode) => [
        actionCode,
        evaluation("granted"),
      ])),
    );
    const port = new FrmRbacAuthorizationPort({} as any, dependencies);

    await port.load("ADMIN@ctin.vn");

    expect(port.can("ViewTemplates")).toBe(true);
    expect(port.can("ManageTemplates")).toBe(true);
    expect(port.can("PublishTemplates")).toBe(true);
    expect(port.can("UseRuntimeForms")).toBe(true);
    expect(dependencies.teamMembershipProvider.getActiveTeamsForUser)
      .toHaveBeenCalledWith(expect.objectContaining({
        email: "admin@ctin.vn",
        status: "active",
      }));
    expect(dependencies.authorizationService.evaluateActions).toHaveBeenCalledWith(
      expect.objectContaining({
        userEmail: "admin@ctin.vn",
        supportTeamKeys: ["TEAM_A"],
        m365GroupIds: [],
        isSiteAdminFallback: false,
      }),
      FRM_PERMISSION_ACTION_CODES,
    );
  });

  it("does not infer FRM access from legacy role names or team membership alone", async () => {
    const dependencies = createDependencies({
      [FRM_PERMISSION_TO_ACTION_CODE.ViewTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.ManageTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.PublishTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.UseRuntimeForms]: evaluation("denied"),
    });
    const port = new FrmRbacAuthorizationPort({} as any, dependencies);

    await port.load("agent@ctin.vn");

    expect(port.can("ViewTemplates")).toBe(false);
    expect(port.can("ManageTemplates")).toBe(false);
    expect(port.can("UseRuntimeForms")).toBe(false);
  });

  it("fails closed for indeterminate or invalid DataScope evaluations", async () => {
    const dependencies = createDependencies({
      [FRM_PERMISSION_TO_ACTION_CODE.ViewTemplates]: evaluation("granted", [{ code: "INVALID_JSON" }]),
      [FRM_PERMISSION_TO_ACTION_CODE.ManageTemplates]: evaluation("indeterminate"),
      [FRM_PERMISSION_TO_ACTION_CODE.PublishTemplates]: evaluation("granted"),
      [FRM_PERMISSION_TO_ACTION_CODE.UseRuntimeForms]: evaluation("denied"),
    });
    const port = new FrmRbacAuthorizationPort({} as any, dependencies);

    await port.load("user@ctin.vn");

    expect(port.can("ViewTemplates")).toBe(false);
    expect(port.can("ManageTemplates")).toBe(false);
    expect(port.can("PublishTemplates")).toBe(true);
    expect(port.can("UseRuntimeForms")).toBe(false);
  });

  it("logs the action code, decision, source and issue codes for FRM diagnostics", async () => {
    const runtimeEvaluation = evaluation("granted", [], {
      sources: [{ assignmentId: 7, permissionSetCode: "ADM_SYS_ADMIN" }],
    });
    runtimeEvaluation.sources = [{
      assignmentId: 7,
      principalType: "User",
      principalKey: "admin@ctin.vn",
      permissionSetCode: "ADM_SYS_ADMIN",
    }];
    const dependencies = createDependencies({
      [FRM_PERMISSION_TO_ACTION_CODE.ViewTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.ManageTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.PublishTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.UseRuntimeForms]: runtimeEvaluation,
    });
    const port = new FrmRbacAuthorizationPort({} as any, dependencies, () => true);

    await port.load("ADMIN@ctin.vn");

    expect(info).toHaveBeenCalledWith(
      "[FRM_RUNTIME_ACCESS_RESOLVED]",
      expect.stringContaining('"actionCode":"frm.runtime.use"'),
    );
    expect(info).toHaveBeenCalledWith(
      "[FRM_RUNTIME_ACCESS_RESOLVED]",
      expect.stringContaining('"permissionSetCode":"ADM_SYS_ADMIN"'),
    );
  });

  it("clears previously granted permissions when loading without an email", async () => {
    const dependencies = createDependencies({
      [FRM_PERMISSION_TO_ACTION_CODE.ViewTemplates]: evaluation("granted"),
      [FRM_PERMISSION_TO_ACTION_CODE.ManageTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.PublishTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.UseRuntimeForms]: evaluation("denied"),
    });
    const port = new FrmRbacAuthorizationPort({} as any, dependencies);

    await port.load("user@ctin.vn");
    expect(port.can("ViewTemplates")).toBe(true);

    await port.load(" ");
    expect(port.can("ViewTemplates")).toBe(false);
    expect(dependencies.authorizationService.evaluateActions).toHaveBeenCalledTimes(1);
  });

  it("enforces Project/Customer DataScope for template and runtime access", async () => {
    const dependencies = createDependencies({
      [FRM_PERMISSION_TO_ACTION_CODE.ViewTemplates]: evaluation("granted", [], {
        all: false,
        keyedScopes: { Project: ["PRJ-01"] },
      }),
      [FRM_PERMISSION_TO_ACTION_CODE.ManageTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.PublishTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.UseRuntimeForms]: evaluation("granted", [], {
        all: false,
        keyedScopes: { Customer: ["CUS-01"] },
      }),
    });
    const port = new FrmRbacAuthorizationPort({} as any, dependencies);

    await port.load("scoped@ctin.vn");

    expect(port.canAccessScope!("ViewTemplates", { type: "Default" })).toBe(true);
    expect(port.canAccessScope!("ViewTemplates", { type: "Project", valueKey: "PRJ-01" })).toBe(true);
    expect(port.canAccessScope!("ViewTemplates", { type: "Project", valueKey: "PRJ-02" })).toBe(false);
    expect(port.canAccessRuntimeContext!("UseRuntimeForms", { customerKey: "CUS-01" })).toBe(true);
    expect(port.canAccessRuntimeContext!("UseRuntimeForms", { customerKey: "CUS-02" })).toBe(false);
    expect(port.canAccessRuntimeContext!("UseRuntimeForms", {
      authorizationScope: { type: "Default" },
    })).toBe(true);
    expect(port.canAccessRuntimeContext!("UseRuntimeForms", {})).toBe(false);
  });

  it.each([
    [{ ticketType: "Incident" }, { ticketType: "ServiceRequest" }],
    [{ severity: "Critical" }, { severity: "Low" }],
    [{ status: "InProgress" }, { status: "Closed" }],
  ])("does not reinterpret Ticket resolver fields as standalone FRM Data Scope", async (allowedContext, otherContext) => {
    const dependencies = createDependencies({
      [FRM_PERMISSION_TO_ACTION_CODE.ViewTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.ManageTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.PublishTemplates]: evaluation("denied"),
      [FRM_PERMISSION_TO_ACTION_CODE.UseRuntimeForms]: evaluation("granted", [], {
        all: false,
        keyedScopes: { Customer: ["CUS-01"] },
      }),
    });
    const port = new FrmRbacAuthorizationPort({} as any, dependencies);
    await port.load("runtime@ctin.vn");

    expect(port.canAccessRuntimeContext!("UseRuntimeForms", { customerKey: "CUS-01", ...allowedContext })).toBe(true);
    expect(port.canAccessRuntimeContext!("UseRuntimeForms", { customerKey: "CUS-01", ...otherContext })).toBe(true);
  });
});
