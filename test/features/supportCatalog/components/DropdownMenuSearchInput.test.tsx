import * as React from "react";
import { act, create } from "react-test-renderer";

import { DropdownMenuSearchInput } from "../../../../src/features/supportCatalog/components/DropdownMenuSearchInput";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: any) => require("react").createElement("span", props),
}));

describe("DropdownMenuSearchInput", () => {
  it("exposes a clear search input and forwards keyboard interactions", () => {
    const onChange = jest.fn();
    const onEscape = jest.fn();
    const renderer = create(
      <DropdownMenuSearchInput
        value=""
        onChange={onChange}
        onEscape={onEscape}
        placeholder="Tìm thiết bị..."
      />,
    );

    const input = renderer.root.findByType("input");
    expect(input.props.type).toBe("search");
    expect(input.props.placeholder).toBe("Tìm thiết bị...");
    expect(input.props["aria-label"]).toBe("Tìm thiết bị...");

    act(() => input.props.onChange({ target: { value: "AGM1903" } }));
    expect(onChange).toHaveBeenLastCalledWith("AGM1903");

    const preventDefault = jest.fn();
    act(() => input.props.onKeyDown({ key: "Escape", preventDefault }));
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("provides a clear action when the search term exists", () => {
    const onChange = jest.fn();
    const renderer = create(<DropdownMenuSearchInput value="Cisco" onChange={onChange} />);

    act(() => renderer.root.findByProps({ "aria-label": "Xóa tìm kiếm" }).props.onClick());
    expect(onChange).toHaveBeenCalledWith("");
  });
});
