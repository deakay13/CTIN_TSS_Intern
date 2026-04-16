import * as React from "react";
import { create } from "react-test-renderer";
import { PersonalEffortWidget } from "../../../../src/features/home/components/widgets/PersonalEffortWidget/PersonalEffortWidget";

const mockUseHomeDashboard = jest.fn();
const mockInlineAlert = jest.fn((_: unknown) => null);
const SRMRole = {
  Manager: "Manager",
  UnitManager: "UnitManager",
  Employee: "Employee",
} as const;

jest.mock("@core/repositories/DepartmentRepository", () => ({
  SRMRole: {
    Manager: "Manager",
    UnitManager: "UnitManager",
    Employee: "Employee",
  },
}));

jest.mock("../../../../src/features/home/components/HomeDashboardContext", () => ({
  useHomeDashboard: () => mockUseHomeDashboard(),
}));

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: (props: unknown) => mockInlineAlert(props),
}));

jest.mock(
  "../../../../src/features/home/components/widgets/HomeCell/HomeCell",
  () => ({
    HomeCell: ({ children }: { children: React.ReactNode }) =>
      React.createElement("div", { "data-testid": "home-cell" }, children),
  }),
);

const createDashboardState = (overrides: Record<string, unknown> = {}): any => ({
  loading: false,
  effortError: null,
  personalEffort: 3.5,
  effortLimit: 40,
  role: SRMRole.Employee,
  managerSummary: {
    headcount: 0,
    totalEffort: 0,
    totalHeadcount: 0,
  },
  ...overrides,
});

const flattenText = (node: any): string => {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map((child) => flattenText(child)).join("");
  return flattenText(node.children);
};

describe("PersonalEffortWidget", () => {
  beforeEach(() => {
    mockUseHomeDashboard.mockReset();
    mockInlineAlert.mockClear();
  });

  it("hiển thị effort cá nhân theo quota ngày chuẩn tuần", () => {
    mockUseHomeDashboard.mockReturnValue(createDashboardState());

    const renderer = create(
      React.createElement(PersonalEffortWidget, { size: "2-cell-horizontal" }),
    );
    const text = flattenText(renderer.toJSON());

    expect(text).toContain("0.4");
    expect(text).toContain("/ 5.0 ngày");
    expect(text).toContain("Theo dõi báo cáo effort của cá nhân trong kỳ.");
    expect(mockInlineAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        message: "Cảnh báo: cá nhân còn thiếu 4.6 ngày để đạt mục tiêu kỳ này.",
      }),
    );

    renderer.unmount();
  });

  it("dùng tổng effort và toàn bộ headcount cho unit manager", () => {
    mockUseHomeDashboard.mockReturnValue(
      createDashboardState({
        personalEffort: 1.5,
        role: SRMRole.UnitManager,
        managerSummary: {
          headcount: 2,
          totalEffort: 6.5,
          totalHeadcount: 4,
        },
      }),
    );

    const renderer = create(
      React.createElement(PersonalEffortWidget, { size: "2-cell-horizontal" }),
    );
    const text = flattenText(renderer.toJSON());

    expect(text).toContain("0.8");
    expect(text).toContain("/ 20.0 ngày");
    expect(text).toContain("Theo dõi báo cáo effort của toàn phòng trong kỳ.");
    expect(mockInlineAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        message: "Cảnh báo: toàn phòng còn thiếu 19.2 ngày để đạt mục tiêu kỳ này.",
      }),
    );

    renderer.unmount();
  });
});
