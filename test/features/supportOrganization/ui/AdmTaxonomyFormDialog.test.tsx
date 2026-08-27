import * as React from "react";
import { Dropdown } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { AdmTaxonomyFormDialog } from "@features/supportOrganization/ui/components/AdmTaxonomyFormDialog";

jest.mock("@core/ui", () => {
  const React = require("react");
  return {
    Modal: (props: any) => React.createElement("modal", props, props.children, props.footer),
    ModalPrimaryButton: (props: any) => React.createElement("modal-primary-button", props, props.children),
    ModalSecondaryButton: (props: any) => React.createElement("modal-secondary-button", props, props.children),
  };
});

jest.mock("@core/ui/fields", () => {
  const React = require("react");
  return {
    ConfirmDialog: (props: any) => React.createElement("confirm-dialog", props),
  };
});

const activeDomain = {
  id: 101,
  code: "DOMAIN-OPS",
  title: "Lĩnh vực vận hành",
  sortOrder: 0,
  isActive: true,
};

describe("AdmTaxonomyFormDialog", () => {
  const renderSpecializationDialog = async (onDismiss = jest.fn()): Promise<ReactTestRenderer> => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <AdmTaxonomyFormDialog
          isOpen
          kind="specialization"
          initialParentId={activeDomain.id}
          domains={[activeDomain]}
          specializations={[]}
          isSaving={false}
          onDismiss={onDismiss}
          onSave={jest.fn().mockResolvedValue(true)}
        />,
      );
      await Promise.resolve();
    });
    return renderer;
  };

  it("preselects the parent passed from the previous creation step", async () => {
    const renderer = await renderSpecializationDialog();
    const parentDropdown = renderer.root.findByType(Dropdown);

    expect(parentDropdown.props.selectedKey).toBe(activeDomain.id);
    expect(parentDropdown.props.disabled).toBe(true);
    expect(renderer.root.findAllByProps({ children: "Được chọn từ bước trước." })).toHaveLength(1);
  });

  it("asks for confirmation before discarding changed form data", async () => {
    const onDismiss = jest.fn();
    const renderer = await renderSpecializationDialog(onDismiss);
    const titleField = renderer.root.findByProps({ label: "Tên Chuyên môn" });
    const cancelButton = renderer.root.findByType("modal-secondary-button" as any);

    act(() => { titleField.props.onChange(undefined, "Chuyên môn đã sửa"); });
    act(() => { cancelButton.props.onClick(); });

    let confirmation = renderer.root.findByType("confirm-dialog" as any);
    expect(confirmation.props.open).toBe(true);

    act(() => { confirmation.props.onCancel(); });
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => { cancelButton.props.onClick(); });
    confirmation = renderer.root.findByType("confirm-dialog" as any);
    act(() => { confirmation.props.onConfirm(); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
