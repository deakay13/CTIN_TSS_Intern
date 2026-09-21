import * as React from "react";
import { create } from "react-test-renderer";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import {
  getProjectDateGridColumns,
  getProjectPrimaryGridColumns,
  ProjectFormModal,
} from "../../../../src/features/supportCatalog/components/ProjectManager/ProjectFormModal";
import { ProjectPoPicker } from "../../../../src/features/supportCatalog/components/ProjectManager/ProjectPoPicker";
import { EMPTY_DRAFT } from "../../../../src/features/supportCatalog/viewmodels/useProjectForm";

describe("ProjectFormModal responsive layout", () => {
  it.each([
    ["mobile", true, false, "1fr", "1fr"],
    ["tablet", false, true, "repeat(2, 1fr)", "repeat(2, 1fr)"],
    ["desktop", false, false, "repeat(3, 1fr)", "repeat(2, 1fr)"],
  ])("uses the expected %s grid", (_viewport, isMobile, isTablet, primaryColumns, dateColumns) => {
    expect(getProjectPrimaryGridColumns(isMobile, isTablet)).toBe(primaryColumns);
    expect(getProjectDateGridColumns(isMobile)).toBe(dateColumns);
  });

  it("shows the calculated customer warning as a read-only field", () => {
    const renderer = create(
      React.createElement(ProjectFormModal, {
        isOpen: true,
        onClose: jest.fn(),
        draft: EMPTY_DRAFT,
        setDraft: jest.fn() as any,
        customerWarning: "WARNING",
        isSaving: false,
        onSubmit: jest.fn() as any,
        isMobile: false,
        isTablet: false,
        dynamicCategories: [],
        dynamicDeviceOptions: [],
        dynamicPoOptions: [{ value: "2", label: "PO 2" }],
        dynamicSlaOptions: [],
        isSlaOptionsLoading: false,
        onRetrySlaOptions: jest.fn(),
      }),
    );

    const warningField = renderer.root.findAllByType(CustomTextField)
      .find((field) => field.props.label === "Cảnh báo Khách hàng");

    expect(warningField?.props.value).toBe("WARNING");
    expect(warningField?.props.readOnly).toBe(true);
    expect(renderer.root.findAllByType(CustomCheckbox)).toHaveLength(1);
    expect(renderer.root.findByType(ProjectPoPicker).props.options).toEqual([{ key: "2", text: "PO 2" }]);
  });
});
