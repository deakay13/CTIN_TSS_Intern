import { renderHook, flushPromises } from "../../../helpers/renderHook";
import {
  EFFORT_LIMIT,
  useHomePageVM,
} from "../../../../src/features/home/viewmodels/useHomePageVM";

let mockWorklogServiceInstance: any;
let mockProjectServiceInstance: any;
let mockWorklogRepoInstance: any;
let mockPlanRepoInstance: any;
let mockWeeklyReportRepoInstance: any;
let mockDepartmentRepoInstance: any;
let mockProjectRepoInstance: any;

const SRMRole = {
  Manager: "Manager",
  UnitManager: "UnitManager",
  Employee: "Employee",
} as const;

type TSRMRole = (typeof SRMRole)[keyof typeof SRMRole];

jest.mock("../../../../src/features/reports/repositories/WorklogRepository", () => ({
  __esModule: true,
  default: jest.fn(() => mockWorklogRepoInstance),
}));

jest.mock("../../../../src/features/reports/repositories/PlanRepository", () => ({
  __esModule: true,
  default: jest.fn(() => mockPlanRepoInstance),
}));

jest.mock("../../../../src/features/reports/repositories/WeeklyReportRepository", () => ({
  __esModule: true,
  default: jest.fn(() => mockWeeklyReportRepoInstance),
}));

jest.mock("../../../../src/core/repositories/DepartmentRepository", () => ({
  __esModule: true,
  SRMRole: {
    Manager: "Manager",
    UnitManager: "UnitManager",
    Employee: "Employee",
  },
  default: jest.fn(() => mockDepartmentRepoInstance),
}));

jest.mock("../../../../src/features/projects/repositories/ProjectRepository", () => ({
  __esModule: true,
  default: jest.fn(() => mockProjectRepoInstance),
}));

jest.mock("../../../../src/features/reports/services/WorklogService", () => ({
  __esModule: true,
  default: jest.fn(() => mockWorklogServiceInstance),
}));

jest.mock("../../../../src/features/projects/services/ProjectService", () => ({
  __esModule: true,
  default: jest.fn(() => mockProjectServiceInstance),
}));

jest.mock("../../../../src/features/reports/services/WeekHelper", () => ({
  getCurrentWeek: jest.fn(() => ({
    week: 14,
    year: 2026,
  })),
}));

jest.mock("@core/helper", () => ({
  safeAction: jest.fn(async (fn: () => Promise<unknown>) => {
    try {
      return { success: true, data: await fn() };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }),
  createLogger: jest.fn(() => ({
    error: jest.fn(),
    warn: jest.fn(),
    table: jest.fn(),
    log: jest.fn(),
  })),
}));

const createContext = () =>
  ({
    pageContext: {
      web: { absoluteUrl: "https://mock.sharepoint.com" },
    },
  }) as any;

const createCurrentUser = (email: string) =>
  ({
    email,
    displayName: "Test User",
  }) as any;

const createProject = (
  id: number,
  overrides: {
    leaderEmail?: string;
    memberEmails?: string[];
    statusTitle?: string;
    title?: string;
  } = {},
) => ({
  id,
  title: `Project ${id}`,
  statusTitle: id % 2 === 0 ? "Active" : "Draft",
  leaderEmail: "",
  memberEmails: [] as string[],
  ...overrides,
});

const createWorklogServiceMock = (
  role: TSRMRole,
  ownLogs: Array<{ effort: number; activityType: string }>,
  teamLogs: Array<{ effort: number; employeeEmail: string }> = [],
) => ({
  getScopeInfo: jest.fn().mockResolvedValue({
    role,
    scope:
      role === SRMRole.Manager
        ? "center"
        : role === SRMRole.UnitManager
          ? "department"
          : "own",
    departmentCode: "TVGP-01",
  }),
  getWorklogsByWeek: jest.fn(
    async (
      _week: number,
      _year: number,
      _email: string,
      scopeInfo?: { scope?: string },
    ) => {
      if (scopeInfo?.scope === "own") return ownLogs;
      return teamLogs;
    },
  ),
});

const createProjectServiceMock = (role: TSRMRole, projects: any[]) => ({
  getScopeInfo: jest.fn().mockResolvedValue({
    role,
    scope:
      role === SRMRole.Manager
        ? "center"
        : role === SRMRole.UnitManager
          ? "department"
          : "assigned",
    departmentCode: "TVGP-01",
  }),
  getProjectsByScope: jest.fn().mockResolvedValue(projects),
});

describe("useHomePageVM", () => {
  beforeEach(() => {
    mockWorklogRepoInstance = {};
    mockPlanRepoInstance = {};
    mockWeeklyReportRepoInstance = {};
    mockDepartmentRepoInstance = {};
    mockProjectRepoInstance = {};
    jest.clearAllMocks();
  });

  it("trả dashboard employee với title cá nhân và ưu tiên project user tham gia", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(
      SRMRole.Employee,
      [
        { effort: 2, activityType: "Project" },
        { effort: 1.5, activityType: "Learning" },
      ],
    );
    mockProjectServiceInstance = createProjectServiceMock(SRMRole.Employee, [
      createProject(2),
      createProject(9, { memberEmails: ["employee@ctin.vn"] }),
      createProject(5),
    ]);

    const context = createContext();
    const currentUser = createCurrentUser("employee@ctin.vn");
    const hook = await renderHook(
      ({ ctx, user }) => useHomePageVM(ctx, user),
      { ctx: context, user: currentUser },
    );

    await flushPromises();
    await hook.rerender({ ctx: context, user: currentUser });

    const result = hook.getResult();

    expect(result.role).toBe(SRMRole.Employee);
    expect(result.homeVariant).toBe("employee");
    expect(result.projectCardTitle).toBe("Dự án đang tham gia");
    expect(result.managerCardTitle).toBe("Tổng quan đơn vị (Tuần này)");
    expect(result.personalEffort).toBe(3.5);
    expect(result.trackedProjects.map((project) => project.id)).toEqual([9, 5, 2]);
    expect(result.managerSummary).toEqual({ headcount: 0, totalEffort: 0 });
    expect(EFFORT_LIMIT).toBe(5);
  });

  it("trả dashboard unit manager với title phòng và summary theo phòng", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(
      SRMRole.UnitManager,
      [{ effort: 4, activityType: "Project" }],
      [
        { effort: 1, employeeEmail: "a@ctin.vn" },
        { effort: 2.5, employeeEmail: "b@ctin.vn" },
        { effort: 3, employeeEmail: "a@ctin.vn" },
      ],
    );
    mockProjectServiceInstance = createProjectServiceMock(SRMRole.UnitManager, [
      createProject(2),
      createProject(7),
      createProject(4),
    ]);

    const context = createContext();
    const currentUser = createCurrentUser("unit.manager@ctin.vn");
    const hook = await renderHook(
      ({ ctx, user }) => useHomePageVM(ctx, user),
      { ctx: context, user: currentUser },
    );

    await flushPromises();
    await hook.rerender({ ctx: context, user: currentUser });

    const result = hook.getResult();

    expect(result.role).toBe(SRMRole.UnitManager);
    expect(result.homeVariant).toBe("unitManager");
    expect(result.projectCardTitle).toBe("Dự án trong phòng");
    expect(result.managerCardTitle).toBe("Tổng quan phòng (Tuần này)");
    expect(result.managerSummary).toEqual({ headcount: 2, totalEffort: 6.5 });
    expect(result.trackedProjects.map((project) => project.id)).toEqual([7, 4, 2]);
  });

  it("trả dashboard manager với title trung tâm và project scope toàn trung tâm", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(
      SRMRole.Manager,
      [{ effort: 5, activityType: "Project" }],
      [
        { effort: 4, employeeEmail: "a@ctin.vn" },
        { effort: 2, employeeEmail: "b@ctin.vn" },
        { effort: 1, employeeEmail: "c@ctin.vn" },
      ],
    );
    mockProjectServiceInstance = createProjectServiceMock(SRMRole.Manager, [
      createProject(1),
      createProject(11),
      createProject(8),
    ]);

    const context = createContext();
    const currentUser = createCurrentUser("manager@ctin.vn");
    const hook = await renderHook(
      ({ ctx, user }) => useHomePageVM(ctx, user),
      { ctx: context, user: currentUser },
    );

    await flushPromises();
    await hook.rerender({ ctx: context, user: currentUser });

    const result = hook.getResult();

    expect(result.role).toBe(SRMRole.Manager);
    expect(result.homeVariant).toBe("manager");
    expect(result.projectCardTitle).toBe("Dự án toàn trung tâm");
    expect(result.managerCardTitle).toBe("Tổng quan trung tâm (Tuần này)");
    expect(result.managerSummary).toEqual({ headcount: 3, totalEffort: 7 });
    expect(result.trackedProjects.map((project) => project.id)).toEqual([11, 8, 1]);
  });
});
