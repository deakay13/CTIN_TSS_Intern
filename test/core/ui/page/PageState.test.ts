import * as React from "react";
import { create } from "react-test-renderer";

import { PageState } from "@core/ui/page/PageState";

describe("PageState", () => {
  it("renders semantic loading, empty, and error states with an optional action", () => {
    const retry = jest.fn();
    const loading = create(React.createElement(PageState, { kind: "loading", message: "Đang tải" }));
    const empty = create(React.createElement(PageState, { kind: "empty", message: "Không có dữ liệu" }));
    const error = create(
      React.createElement(PageState, {
        kind: "error",
        message: "Không thể tải dữ liệu",
        action: { label: "Thử lại", onClick: retry },
      }),
    );

    expect(loading.root.findByProps({ role: "status" }).findByType("p").children).toContain("Đang tải");
    expect(empty.root.findByProps({ role: "status" }).findByType("p").children).toContain("Không có dữ liệu");
    expect(error.root.findByProps({ role: "alert" }).findByType("p").children).toContain("Không thể tải dữ liệu");
    error.root.findByProps({ type: "button" }).props.onClick();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
