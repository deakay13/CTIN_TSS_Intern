import * as React from "react";
import { Dropdown, TextField } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import { EmployeeCapabilityFormDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityFormDialog";
import type { IEmployeeCapability, IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";

jest.mock("@core/ui", () => {
  const React = require("react");
  return {
    Modal: (props: any) => React.createElement("modal", props, props.children, props.footer),
    ModalPrimaryButton: (props: any) => React.createElement("modal-primary-button", props, props.children),
    ModalSecondaryButton: (props: any) => React.createElement("modal-secondary-button", props, props.children),
  };
});

const snapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [],
  employees: [
    { id: 12, title: "Nguyễn Văn An", isActive: true },
    { id: 13, title: "Nhân sự ngừng", isActive: false },
  ],
  domains: [
    { id: 3, title: "Hạ tầng", isActive: true },
    { id: 4, title: "Lĩnh vực ngừng", isActive: false },
  ],
  specializations: [
    { id: 22, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 3, isActive: true },
    { id: 23, code: "OLD", title: "Chuyên môn ngừng", domainId: 4, isActive: false },
  ],
  projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
};

const editItem: IEmployeeCapability = {
  id: 10,
  capabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:ALL",
  employeeId: 12,
  employeeTitle: "Nguyễn Văn An",
  specializationId: 22,
  specializationTitle: "Định tuyến mạng",
  specializationCode: "NETWORK-ROUTING",
  domainId: 3,
  domainTitle: "Hạ tầng",
  region: "Miền Bắc",
  maxSupportLevel: "L2",
  capabilityRole: "Engineer",
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  isActive: true,
};

describe("EmployeeCapabilityFormDialog", () => {
  const renderDialog = (overrides: Partial<React.ComponentProps<typeof EmployeeCapabilityFormDialog>> = {}): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(EmployeeCapabilityFormDialog, {
        isOpen: true,
        snapshot,
        isSaving: false,
        loadProjectOptions: jest.fn().mockResolvedValue({ items: [] }),
        onDismiss: jest.fn(),
        onSave: jest.fn().mockResolvedValue(true),
        ...overrides,
      }));
    });
    return renderer;
  };

  const findDropdown = (renderer: ReactTestRenderer, label: string): any =>
    renderer.root.findAllByType(Dropdown).find((item) => item.props.label === label);

  const save = async (renderer: ReactTestRenderer): Promise<void> => {
    await act(async () => renderer.root.findByType("modal-primary-button" as any).props.onClick());
  };

  it("uses Vietnamese labels and only exposes active selector lineage", () => {
    const renderer = renderDialog();
    const domain = findDropdown(renderer, "Lĩnh vực");
    const employee = findDropdown(renderer, "Nhân sự");

    expect(domain).toBeTruthy();
    expect(findDropdown(renderer, "Chuyên môn")).toBeTruthy();
    expect(employee.props.options.map((item: any) => item.key)).toEqual([12]);
    expect(domain.props.options.map((item: any) => item.key)).toEqual([3]);
  });

  it("keeps Domain as a selector only and saves an omitted project as undefined", async () => {
    const onSave = jest.fn().mockResolvedValue(true);
    const renderer = renderDialog({ item: editItem, onSave });

    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      employeeId: 12,
      specializationId: 22,
      projectId: undefined,
    }));
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("domainId");
  });

  it("disables immutable identity fields when editing", () => {
    const renderer = renderDialog({ item: editItem });

    expect(findDropdown(renderer, "Nhân sự").props.disabled).toBe(true);
    expect(findDropdown(renderer, "Lĩnh vực").props.disabled).toBe(true);
    expect(findDropdown(renderer, "Chuyên môn").props.disabled).toBe(true);
    expect(findDropdown(renderer, "Khu vực").props.disabled).toBe(true);
  });

  it("shows local date validation and prevents save", async () => {
    const onSave = jest.fn();
    const renderer = renderDialog({ item: editItem, onSave });
    const endDate = renderer.root.findAllByType(TextField).find((item) => item.props.label === "Ngày kết thúc hiệu lực")!;

    act(() => endDate.props.onChange(undefined, "2026-08-24"));
    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(renderer.root.findAllByType(TextField).find((item) => item.props.label === "Ngày kết thúc hiệu lực")!.props.errorMessage)
      .toBe("Ngày kết thúc không được trước ngày bắt đầu.");
  });

  it("disables saving when required selector data is unavailable", () => {
    const renderer = renderDialog({ snapshot: { ...snapshot, employees: [] } });

    expect(renderer.root.findByType("modal-primary-button" as any).props.disabled).toBe(true);
  });

  it("keeps the selected inactive reference visible and editable for an existing record", () => {
    const inactiveItem: IEmployeeCapability = {
      ...editItem,
      employeeId: 13,
      employeeTitle: "Nhân sự ngừng",
      domainId: 4,
      domainTitle: "Lĩnh vực ngừng",
      specializationId: 23,
      specializationTitle: "Chuyên môn ngừng",
      specializationCode: "OLD",
    };
    const renderer = renderDialog({ item: inactiveItem });

    expect(findDropdown(renderer, "Nhân sự").props.options.map((option: any) => option.key)).toContain(13);
    expect(findDropdown(renderer, "Lĩnh vực").props.options.map((option: any) => option.key)).toContain(4);
    expect(findDropdown(renderer, "Chuyên môn").props.options.map((option: any) => option.key)).toContain(23);
    expect(renderer.root.findByType("modal-primary-button" as any).props.disabled).toBe(false);
  });
});
