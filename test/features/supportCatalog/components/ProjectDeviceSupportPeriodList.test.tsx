import * as React from "react";
import { create } from "react-test-renderer";
import { ProjectDeviceSupportPeriodList } from "@features/supportCatalog/components/ProjectManager/ProjectDeviceSupportPeriodList";

jest.mock("@core/ui/table/DataTable", () => ({ __esModule: true, default: (props: any) => React.createElement("data-table", props) }));
jest.mock("@core/ui/page/PageState", () => ({ PageState: (props: any) => React.createElement("page-state", props) }));

describe("ProjectDeviceSupportPeriodList", () => {
  it("exposes loading, retry and empty states", () => {
    expect(create(<ProjectDeviceSupportPeriodList items={[]} loading />).root.findByType("page-state" as any).props.kind).toBe("loading");
    const retry = jest.fn();
    const error = create(<ProjectDeviceSupportPeriodList items={[]} error="Lỗi tải" onRetry={retry} />);
    error.root.findByType("page-state" as any).props.action.onClick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(create(<ProjectDeviceSupportPeriodList items={[]} />).root.findByType("page-state" as any).props.kind).toBe("empty");
  });
  it.each([600, 900, 1280])("preserves both historical periods in a bounded table at %spx", width => {
    window.innerWidth = width;
    const base = { projectId: 1, deviceId: 2, serialNumber: "SN1", poCode: "" };
    const rendered = create(<ProjectDeviceSupportPeriodList items={[{ ...base, id: 1, supportStartAt: "2022-01-01" }, { ...base, id: 2, supportEndAt: "2024-01-01" }]} />);
    const table = rendered.root.findByType("data-table" as any);
    expect(table.props.items).toHaveLength(2);
    expect(table.props.pageSize).toBe(10);
    expect(table.props.columns.find((column: any) => column.id === "po").render(base)).toContain("dữ liệu lịch sử");
    expect(table.props.columns.find((column: any) => column.id === "start").render(base)).toBe("Chưa có thông tin");
    expect(rendered.root.findByType("section").props.style).toMatchObject({ minWidth: 0, overflowX: "auto" });
  });
});
