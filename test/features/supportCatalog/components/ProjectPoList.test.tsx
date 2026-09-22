import * as React from "react";
import { create } from "react-test-renderer";
import { ProjectPoList } from "@features/supportCatalog/components/ProjectManager/ProjectPoList";

jest.mock("@core/ui/table/DataTable", () => ({ __esModule: true, default: (props: any) => React.createElement("data-table", props) }));
jest.mock("@core/ui/page/PageState", () => ({ PageState: (props: any) => React.createElement("page-state", props) }));

describe("ProjectPoList", () => {
  it("renders loading, retryable error, empty and populated states", () => {
    expect(create(<ProjectPoList items={[]} loading />).root.findByType("page-state" as any).props.kind).toBe("loading");
    const retry = jest.fn();
    expect(create(<ProjectPoList items={[]} error="Lỗi" onRetry={retry} />).root.findByType("page-state" as any).props.action.label).toBe("Thử lại");
    expect(create(<ProjectPoList items={[]} />).root.findByType("page-state" as any).props.kind).toBe("empty");
    const list = create(<ProjectPoList items={[{ id: 7, projectId: 10, poCode: "PO1", serviceStartAt: "2025-01-01", serviceEndAt: "2025-12-31", status: "Active", deviceCount: 2 }]} />);
    const table = list.root.findByType("data-table" as any);
    expect(table.props.scrollMode).toBe("page");
    expect(table.props.columns.map((column: any) => column.id)).toEqual(["poCode", "dates", "devices", "status"]);
  });
});
