/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { IntakeRejectModal } from "@features/intakeRequest/components/IntakeRejectModal/IntakeRejectModal";

jest.mock("@fluentui/react", () => ({
  Icon: () => null,
}));

jest.mock("@core/ui/buttons/ActionButton", () => ({
  __esModule: true,
  default: (props: any) => React.createElement("action-button", props),
}));

jest.mock("@core/ui/fields/DropdownField", () => ({
  __esModule: true,
  default: (props: any) => React.createElement("dropdown-field", props),
}));

jest.mock("@core/ui/fields/Textarea", () => ({
  __esModule: true,
  default: (props: any) => React.createElement("textarea-field", props),
}));

jest.mock("@core/ui/InlineAlert/InlineAlert", () => ({
  __esModule: true,
  default: (props: any) => React.createElement("inline-alert", props),
}));

jest.mock("@core/ui/Modal/Modal", () => ({
  __esModule: true,
  default: (props: any) => React.createElement("modal", props, props.children, props.footer),
}));

jest.mock("@core/ui/SearchableDropdown/SearchableDropdown", () => ({
  SearchableDropdown: (props: any) => React.createElement("searchable-dropdown", props),
}));

describe("IntakeRejectModal", () => {
  it("passes the selected original request ID when marking a duplicate", async () => {
    const onReject = jest.fn().mockResolvedValue(undefined);
    let renderer!: ReactTestRenderer;

    await act(async () => {
      renderer = create(
        <IntakeRejectModal
          isOpen
          item={{ id: 1, intakeCode: "INT-2026-172", status: "InReview" } as any}
          allRequests={[
            { id: 1, intakeCode: "INT-2026-172", status: "InReview" },
            { id: 2, intakeCode: "INT-2026-170", subject: "Về việc lỗi phần mềm Kaspersky", status: "Confirmed" },
          ] as any}
          onClose={jest.fn()}
          onReject={onReject}
        />,
      );
    });

    const actionCards = renderer.root.findAll((node) => (
      node.type === "div" && typeof node.props.onClick === "function"
    ));
    expect(actionCards).toHaveLength(2);
    await act(async () => {
      actionCards[1].props.onClick();
    });

    const picker = renderer.root.findByType("searchable-dropdown" as any);
    expect(picker.props.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "2", label: "INT-2026-170 - Về việc lỗi phần mềm Kaspersky" }),
    ]));
    act(() => picker.props.onChange("2"));

    const submitButton = renderer.root.findAllByType("action-button" as any)
      .find((button) => button.props.label === "Báo Trùng lặp")!;
    await act(async () => {
      submitButton.props.onClick();
      await Promise.resolve();
    });

    expect(onReject).toHaveBeenCalledWith(expect.objectContaining({
      intakeId: 1,
      type: "Duplicate",
      masterIntakeId: 2,
    }));
  });
});
