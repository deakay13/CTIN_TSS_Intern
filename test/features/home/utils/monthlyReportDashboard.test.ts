import { buildMonthlyReport } from "../../../../src/features/home/utils/monthlyReportDashboard";

const selectedPeriod = {
  year: 2026,
  startWeek: 10,
  endWeek: 13,
  weeks: [10, 11, 12, 13],
};

const createProject = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  internalCode: "PRJ-001",
  title: "Dự án 1",
  description: "Mô tả",
  milestoneTitle: "Tư vấn",
  currentProgress: "50%",
  statusTitle: "Đang tư vấn",
  customer: "Khách hàng",
  businessUnitCode: "BU1",
  am: "am@ctin.vn",
  technologyIds: [],
  leaderEmail: "lead@ctin.vn",
  memberEmails: ["member@ctin.vn"],
  isSyncedFromPMS: false,
  isDeleted: false,
  histories: [],
  createdAt: "",
  modifiedAt: "",
  ...overrides,
});

const createWorklog = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  employeeEmail: "lead@ctin.vn",
  employeeName: "Lead",
  week: 10,
  year: 2026,
  weekLabel: "Tuần 10/2026",
  activityType: "Project",
  projectId: 1,
  projectTitle: "Dự án 1",
  scopeTitles: ["KS - Khảo sát, làm rõ"],
  effort: 4,
  scope: "",
  description: "",
  nextPlan: "",
  risk: "",
  recommendation: "",
  createdAt: "",
  modifiedAt: "",
  ...overrides,
});

describe("buildMonthlyReport", () => {
  it("keeps system project statuses and counts the status matrix total", () => {
    const projects = [
      createProject({ id: 1, statusTitle: "Đang tư vấn", milestoneTitle: "Tư vấn" }),
      createProject({ id: 2, statusTitle: "Trúng thầu", milestoneTitle: "Làm thầu" }),
      createProject({ id: 3, statusTitle: "Trượt thầu tài chính", milestoneTitle: "Làm thầu" }),
      createProject({ id: 4, statusTitle: "Trượt thầu kỹ thuật", milestoneTitle: "Hỗ trợ kỹ thuật" }),
    ];

    const report = buildMonthlyReport({
      projects: projects as any,
      worklogs: [],
      selectedPeriod,
      scopeLabel: "Toàn trung tâm",
    });

    expect(report.statusLabels).toEqual(expect.arrayContaining([
      "Đang tư vấn",
      "Trúng thầu",
      "Trượt thầu tài chính",
      "Trượt thầu kỹ thuật",
    ]));
    expect(report.statusTotals["Đang tư vấn"]).toBe(1);
    expect(report.statusTotals["Trúng thầu"]).toBe(1);
    expect(report.statusTotals["Trượt thầu tài chính"]).toBe(1);
    expect(report.statusTotals["Trượt thầu kỹ thuật"]).toBe(1);
    expect(report.statusTotals.total).toBe(report.totalProjects);
  });

  it("counts KS/GP/TK scopes, splits effort evenly, and resolves personnel roles from project", () => {
    const projects = [
      createProject({
        leaderEmail: "lead@ctin.vn",
        memberEmails: ["member@ctin.vn"],
      }),
    ];
    const worklogs = [
      createWorklog({
        id: 1,
        employeeEmail: "lead@ctin.vn",
        employeeName: "Lead",
        scopeTitles: ["KS - Khảo sát, làm rõ", "GP - Đưa ra giải pháp, Sizing/BoM"],
        effort: 8,
      }),
      createWorklog({
        id: 2,
        employeeEmail: "member@ctin.vn",
        employeeName: "Member",
        scopeTitles: ["TK - Triển khai"],
        effort: 2,
      }),
      createWorklog({
        id: 3,
        employeeEmail: "outsider@ctin.vn",
        employeeName: "Outsider",
        scopeTitles: ["KS - Khảo sát, làm rõ"],
        effort: 1,
      }),
    ];

    const report = buildMonthlyReport({
      projects: projects as any,
      worklogs: worklogs as any,
      selectedPeriod,
      scopeLabel: "Toàn trung tâm",
    });

    const ks = report.workPackageMatrix.find((row) => row.key === "KS");
    const gp = report.workPackageMatrix.find((row) => row.key === "GP");
    const tk = report.workPackageMatrix.find((row) => row.key === "TK");

    expect(ks).toMatchObject({ peopleProjectCount: 2, worklogCount: 2, effort: 5 });
    expect(gp).toMatchObject({ peopleProjectCount: 1, worklogCount: 1, effort: 4 });
    expect(tk).toMatchObject({ peopleProjectCount: 1, worklogCount: 1, effort: 2 });
    expect(report.appendix02Rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ employeeEmail: "lead@ctin.vn", role: "Chủ trì" }),
      expect.objectContaining({ employeeEmail: "member@ctin.vn", role: "Hỗ trợ" }),
      expect.objectContaining({ employeeEmail: "outsider@ctin.vn", role: "Không xác định" }),
    ]));
  });

  it("does not crash on worklogs without a matching project", () => {
    const report = buildMonthlyReport({
      projects: [],
      worklogs: [
        createWorklog({
          projectId: 999,
          projectTitle: "Không có project",
          employeeEmail: "unknown@ctin.vn",
        }),
      ] as any,
      selectedPeriod,
      scopeLabel: "Toàn trung tâm",
    });

    expect(report.totalProjects).toBe(0);
    expect(report.appendix02Rows[0]).toMatchObject({
      projectTitle: "Không có project",
      role: "Không xác định",
    });
  });
});
