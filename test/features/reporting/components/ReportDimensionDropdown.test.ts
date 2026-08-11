import { initializeIcons } from "@fluentui/react";
import * as React from "react";
import { create } from "react-test-renderer";

import MultiSelectDropdown from "../../../../src/core/ui/MultiSelectDropdown/MultiSelectDropdown";
import { ReportDimensionDropdown } from "../../../../src/features/reporting/components/ReportFilterPanel";

initializeIcons(undefined, { disableWarnings: true });

describe("ReportDimensionDropdown", () => {
  it("keeps controlled selections unique and publishes unique keys in first-seen order", () => {
    const onChange = jest.fn();
    const renderer = create(React.createElement(ReportDimensionDropdown, {
      disabled: false,
      field: "customerCodes",
      group: "customer",
      label: "Khách hàng",
      onChange,
      options: [
        { key: "CUS-A", label: "Khách hàng A" },
        { key: "CUS-B", label: "Khách hàng B" },
      ],
      selectedKeys: ["CUS-A", "CUS-A", "CUS-B"],
    }));
    const dropdown = renderer.root.findByType(MultiSelectDropdown);

    expect(dropdown.props.value).toEqual(["CUS-A", "CUS-B"]);

    dropdown.props.onChange(["CUS-B", "CUS-B", "CUS-A"]);

    expect(onChange).toHaveBeenCalledWith("customerCodes", ["CUS-B", "CUS-A"]);
  });
});
