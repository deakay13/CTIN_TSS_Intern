import {
  HOME_WIDGET_REGISTRY,
  getHomeDashboardLayout,
  getHomeWidgetDefinition,
} from "../../../../src/features/home/components/homeDashboardLayout";

describe("homeDashboardLayout", () => {
  it("trả layout employee theo đúng thứ tự cell", () => {
    expect(getHomeDashboardLayout("employee")).toEqual([
      { id: "personal-effort", size: "1-cell" },
      { id: "effort-breakdown", size: "1-cell" },
      { id: "project-list", size: "2-cell-horizontal" },
    ]);
  });

  it("trả layout manager với summary và project ở hàng đầu", () => {
    expect(getHomeDashboardLayout("manager")).toEqual([
      { id: "manager-summary", size: "2-cell-horizontal" },
      { id: "project-list", size: "2-cell-horizontal" },
      { id: "personal-effort", size: "1-cell" },
      { id: "effort-breakdown", size: "1-cell" },
    ]);
  });

  it("trả loading layout chung để render skeleton theo cell", () => {
    expect(getHomeDashboardLayout("loading")).toEqual([
      { id: "manager-summary", size: "2-cell-horizontal" },
      { id: "project-list", size: "2-cell-horizontal" },
      { id: "personal-effort", size: "1-cell" },
      { id: "effort-breakdown", size: "1-cell" },
    ]);
  });

  it("mọi item trong registry đều resolve được theo id", () => {
    expect(HOME_WIDGET_REGISTRY.every((widget) => getHomeWidgetDefinition(widget.id))).toBe(
      true,
    );
  });
});
