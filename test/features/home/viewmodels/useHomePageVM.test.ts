import { renderHook, flushPromises } from "../../../helpers/renderHook";
import { useHomePageVM } from "../../../../src/features/home/viewmodels/useHomePageVM";
import { EFFORT_LIMIT } from "../../../../src/features/home/constants/homeDashboard.constants";

let mockWorklogServiceInstance: any;
let mockProjectServiceInstance: any;
let mockWorklogRepoInstance: any;
let mockPlanRepoInstance: any;
let mockWeeklyReportRepoInstance: any;
let mockDepartmentRepoInstance: any;
let mockProjectRepoInstance: any;
let mockCategoryRepoInstance: any;

const TSSRole = {
  Manager: "Manager",
  UnitManager: "UnitManager",
  Employee: "Employee",
} as const;

type TTSSRole = (typeof TSSRole)[keyof typeof TSSRole];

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
  TSSRole: {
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

jest.mock("../../../../src/features/categories/repositories/CategoryRepository", () => ({
  __esModule: true,
  default: jest.fn(() => mockCategoryRepoInstance),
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

type WorklogStub = {
  effort: number;
  activityType?: string;
  employeeEmail?: string;
  categoryId?: number;
  categoryTitle?: string;
  phaseId?: number;
  phaseTitle?: string;
  statusId?: number;
  statusTitle?: string;
};

const createWorklogServiceMock = (
  role: TTSSRole,
  ownLogs: WorklogStub[],
  teamLogs: WorklogStub[] = [],
) => ({
  getScopeInfo: jest.fn().mockResolvedValue({
    role,
    scope:
      role === TSSRole.Manager
        ? "center"
        : role === TSSRole.UnitManager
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
  getWorklogsByWeekRange: jest.fn(
    async (
      _startWeek: number,
      _endWeek: number,
      _year: number,
      _email: string,
      scopeInfo?: { scope?: string },
    ) => {
      if (scopeInfo?.scope === "own") return ownLogs;
      return teamLogs;
    },
  ),
  getWeeklyReportsByRange: jest.fn().mockResolvedValue([]),
});

const createProjectServiceMock = (role: TTSSRole, projects: any[]) => ({
  getScopeInfo: jest.fn().mockResolvedValue({
    role,
    scope:
      role === TSSRole.Manager
        ? "center"
        : role === TSSRole.UnitManager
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
    mockDepartmentRepoInstance = {
      getEmailsByDeptCode: jest.fn().mockResolvedValue([]),
      getCenterEmails: jest.fn().mockResolvedValue([]),
    };
    mockProjectRepoInstance = {};
    mockCategoryRepoInstance = {
      getAll: jest.fn().mockResolvedValue([]),
    };
    jest.clearAllMocks();
  });

  it("trả dashboard employee với title cá nhân và ưu tiên project user tham gia", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(
      TSSRole.Employee,
      [
        { effort: 2, activityType: "Project" },
        { effort: 1.5, activityType: "Learning" },
      ],
    );
    mockProjectServiceInstance = createProjectServiceMock(TSSRole.Employee, [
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

    expect(result.role).toBe(TSSRole.Employee);
    expect(result.homeVariant).toBe("employee");
    expect(result.projectCardTitle).toBe("Dự án đang tham gia");
    expect(result.managerCardTitle).toBe("Tổng quan đơn vị tuần này");
    expect(result.personalEffort).toBe(3.5);
    expect(result.trackedProjects.map((project) => project.id)).toEqual([9, 5, 2]);
    expect(result.managerSummary).toEqual({ headcount: 0, totalEffort: 0, totalHeadcount: 0 });
    expect(EFFORT_LIMIT).toBe(5);
  });

  it("builds phase breakdown by worklog count within each activity type", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(TSSRole.Employee, [
      {
        effort: 0.5,
        activityType: "Project",
        categoryId: 1,
        categoryTitle: "AI",
        phaseId: 10,
        phaseTitle: "Dang thuc hien",
        statusId: 100,
        statusTitle: "On Track",
      },
      {
        effort: 2,
        activityType: "Project",
        categoryId: 1,
        categoryTitle: "AI",
        phaseId: 10,
        phaseTitle: "Dang thuc hien",
        statusId: 101,
        statusTitle: "At Risk",
      },
      {
        effort: 3,
        activityType: "Project",
        categoryId: 1,
        categoryTitle: "AI",
        phaseId: 11,
        phaseTitle: "Hoan thanh",
        statusId: 100,
        statusTitle: "On Track",
      },
      {
        effort: 1,
        activityType: "Seminar",
        categoryId: 2,
        categoryTitle: "Cloud",
        phaseId: 12,
        phaseTitle: "Chuan bi",
        statusId: 102,
        statusTitle: "Open",
      },
    ]);
    mockProjectServiceInstance = createProjectServiceMock(TSSRole.Employee, []);

    const context = createContext();
    const currentUser = createCurrentUser("employee@ctin.vn");
    const hook = await renderHook(
      ({ ctx, user }) => useHomePageVM(ctx, user),
      { ctx: context, user: currentUser },
    );

    await flushPromises();
    await hook.rerender({ ctx: context, user: currentUser });

    const result = hook.getResult();
    const projectPhase = result.categoryBreakdown.phase.find((group) => group.key === "Project");
    const seminarPhase = result.categoryBreakdown.phase.find((group) => group.key === "Seminar");

    expect(projectPhase).toMatchObject({
      key: "Project",
      totalCount: 3,
      items: [
        expect.objectContaining({
          title: "Dang thuc hien",
          worklogCount: 2,
          effort: 0,
        }),
        expect.objectContaining({
          title: "Hoan thanh",
          worklogCount: 1,
          effort: 0,
        }),
      ],
    });
    expect(seminarPhase).toMatchObject({
      key: "Seminar",
      totalCount: 1,
      items: [
        expect.objectContaining({
          title: "Chuan bi",
          worklogCount: 1,
          effort: 0,
        }),
      ],
    });
  });

  it("trả dashboard unit manager với title phòng và summary theo phòng", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(
      TSSRole.UnitManager,
      [{ effort: 4, activityType: "Project" }],
      [
        { effort: 1, employeeEmail: "a@ctin.vn" },
        { effort: 2.5, employeeEmail: "b@ctin.vn" },
        { effort: 3, employeeEmail: "a@ctin.vn" },
      ],
    );
    mockProjectServiceInstance = createProjectServiceMock(TSSRole.UnitManager, [
      createProject(2),
      createProject(7),
      createProject(4),
    ]);
    mockDepartmentRepoInstance.getEmailsByDeptCode.mockResolvedValue([
      "a@ctin.vn",
      "b@ctin.vn",
      "c@ctin.vn",
      "unit.manager@ctin.vn",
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

    expect(result.role).toBe(TSSRole.UnitManager);
    expect(result.homeVariant).toBe("unitManager");
    expect(result.projectCardTitle).toBe("Dự án trong phòng");
    expect(result.managerCardTitle).toBe("Tổng quan phòng tuần này");
    expect(result.managerSummary).toEqual({
      headcount: 2,
      totalEffort: 6.5,
      totalHeadcount: 4,
    });
    expect(result.trackedProjects.map((project) => project.id)).toEqual([7, 4, 2]);
  });

  it("trả dashboard manager với title trung tâm và project scope Toàn trung tâm", async () => {
    mockWorklogServiceInstance = createWorklogServiceMock(
      TSSRole.Manager,
      [{ effort: 5, activityType: "Project" }],
      [
        { effort: 4, employeeEmail: "a@ctin.vn" },
        { effort: 2, employeeEmail: "b@ctin.vn" },
        { effort: 1, employeeEmail: "c@ctin.vn" },
      ],
    );
    mockProjectServiceInstance = createProjectServiceMock(TSSRole.Manager, [
      createProject(1),
      createProject(11),
      createProject(8),
    ]);
    mockDepartmentRepoInstance.getCenterEmails.mockResolvedValue([
      "a@ctin.vn",
      "b@ctin.vn",
      "c@ctin.vn",
      "d@ctin.vn",
      "manager@ctin.vn",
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

    expect(result.role).toBe(TSSRole.Manager);
    expect(result.homeVariant).toBe("manager");
    expect(result.projectCardTitle).toBe("Dự án Toàn trung tâm");
    expect(result.managerCardTitle).toBe("Tổng quan trung tâm tuần này");
    expect(result.managerSummary).toEqual({
      headcount: 3,
      totalEffort: 7,
      totalHeadcount: 5,
    });
    expect(result.trackedProjects.map((project) => project.id)).toEqual([11, 8, 1]);
  });
});
