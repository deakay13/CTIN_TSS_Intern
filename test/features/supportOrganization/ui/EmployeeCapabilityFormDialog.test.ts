import * as React from "react";
import { DefaultButton, Dropdown } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";

let mockViewportWidth = 1025;
jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint = 768) => mockViewportWidth <= breakpoint,
}));

import { EmployeeCapabilityFormDialog } from "@features/supportOrganization/ui/components/EmployeeCapabilityFormDialog";
import { AdmEmployeePicker } from "@features/supportOrganization/ui/components/AdmEmployeePicker";
import DateField from "@core/ui/DateField/DateField";
import type { IEmployeeCapability, IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";

jest.mock("@core/ui", () => {
  const React = require("react");
  return {
    SidePanel: (props: any) => React.createElement("side-panel", props, props.children, props.footer),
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
  afterEach(() => {
    mockViewportWidth = 1025;
  });

  const renderDialog = (overrides: Partial<React.ComponentProps<typeof EmployeeCapabilityFormDialog>> = {}): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(EmployeeCapabilityFormDialog, {
        isOpen: true,
        snapshot,
        isSaving: false,
        onDismiss: jest.fn(),
        onSave: jest.fn().mockResolvedValue(true),
        ...overrides,
      }));
    });
    return renderer;
  };

  const findDropdown = (renderer: ReactTestRenderer, label: string): any =>
    renderer.root.findAllByType(Dropdown).find((item) => item.props.label === label);

  const findDateField = (renderer: ReactTestRenderer, label: string): any =>
    renderer.root.findAllByType(DateField).find((item) => item.props.label === label);

  const save = async (renderer: ReactTestRenderer): Promise<void> => {
    await act(async () => renderer.root.findByType("modal-primary-button" as any).props.onClick());
  };

  it("prefills employee, specialization and region without inferring role or effective date", async () => {
    const onSave = jest.fn();
    const renderer = renderDialog({
      onSave,
      initialValues: {
        employeeId: 12,
        specializationIds: [22],
        region: "Miền Bắc",
      },
    });

    expect(renderer.root.findByType(AdmEmployeePicker).props.values).toEqual([12]);
    expect(findDropdown(renderer, "Chuyên môn (tùy chọn)").props.selectedKey).toBe(22);
    expect(findDropdown(renderer, "Khu vực").props.selectedKey).toBe("Miền Bắc");

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(findDateField(renderer, "Ngày bắt đầu hiệu lực")?.props.error)
      .toBe("Vui lòng chọn Ngày bắt đầu hiệu lực.");
  });

  it("keeps edit-item identity values ahead of create initial values", () => {
    const renderer = renderDialog({
      item: editItem,
      initialValues: {
        employeeId: 13,
        specializationIds: [23],
        region: "Miền Nam",
      },
    });

    expect(renderer.root.findByType(AdmEmployeePicker).props.value).toBe(12);
    expect(findDropdown(renderer, "Chuyên môn (tùy chọn)").props.selectedKey).toBe(22);
    expect(findDropdown(renderer, "Khu vực").props.selectedKey).toBe("Miền Bắc");
  });

  it("prefills existing edit-item dates in dd/MM/yyyy without day shift", () => {
    const renderer = renderDialog({ item: editItem });
    const startDateField = findDateField(renderer, "Ngày bắt đầu hiệu lực");
    expect(startDateField.props.value).toBe("25/08/2026");
  });

  it("ignores inactive and unknown specialization initial values", () => {
    const renderer = renderDialog({
      initialValues: {
        employeeId: 12,
        specializationIds: [23, 999],
        region: "Miền Bắc",
      },
    });

    expect(findDropdown(renderer, "Chuyên môn (tùy chọn)").props.selectedKey).toBe('');
    expect(renderer.root.findAllByProps({ "data-testid": "capability-selection-row" })).toHaveLength(1);
  });

  it("uses Vietnamese labels and only exposes active selector lineage", () => {
    const renderer = renderDialog();
    expect(renderer.root.findByType("side-panel" as any).props).toMatchObject({
      width: "extra-wide",
      isBlocking: false,
    });
    const specialization = findDropdown(renderer, "Chuyên môn (tùy chọn)");
    const employee = renderer.root.findByType(AdmEmployeePicker);

    expect(specialization).toBeTruthy();
    expect(findDropdown(renderer, "Lĩnh vực").props.required).toBe(true);
    expect(specialization.props.required).not.toBe(true);
    expect(findDropdown(renderer, "Công nghệ (tùy chọn)").props.disabled).toBe(true);
    expect(employee.props.employees.map((item: any) => item.id)).toEqual([12]);
    expect(findDropdown(renderer, "Lĩnh vực").props.options.map((item: any) => item.key)).toEqual([3]);
    expect(renderer.root.findAllByType(Dropdown).some((item) => item.props.label === "Cấp hỗ trợ")).toBe(false);
  });

  it("does not expose legacy role or project controls", () => {
    const renderer = renderDialog({ item: editItem });

    expect(renderer.root.findAllByType(Dropdown).some((item) => item.props.label === "Vai trò")).toBe(false);
    expect(renderer.root.findAllByType(Dropdown).some((item) => item.props.label === "Dự án")).toBe(false);
    expect(renderer.root.findAll((node) => typeof node.props?.children === "string" && /Vai trò|Dự án/.test(node.props.children))).toHaveLength(0);
  });

  it("creates one batch row per specialization without legacy role or project fields", async () => {
    const onSave = jest.fn().mockResolvedValue(true);
    const onSaveBatch = jest.fn().mockResolvedValue(true);
    const batchSnapshot: IEmployeeCapabilitySnapshot = {
      ...snapshot,
      specializations: [
        ...snapshot.specializations,
        { id: 24, code: "DATABASE", title: "Cơ sở dữ liệu", domainId: 3, isActive: true },
      ],
    };
    const renderer = renderDialog({ snapshot: batchSnapshot, onSave, onSaveBatch });
    const employee = renderer.root.findByType(AdmEmployeePicker);
    act(() => employee.props.onChangeMultiple([12]));

    const specialization = findDropdown(renderer, "Chuyên môn (tùy chọn)");
    act(() => findDropdown(renderer, "Lĩnh vực").props.onChange(undefined, { key: 3 }));
    act(() => findDropdown(renderer, "Chuyên môn (tùy chọn)").props.onChange(undefined, { key: 22 }));
    act(() => renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === 'Thêm dòng năng lực')!.props.onClick!());
    const animatedRows = renderer.root.findAllByProps({ 'data-testid': 'capability-selection-row' });
    expect(animatedRows[0].props.className).toBeUndefined();
    expect(animatedRows[1].props.className).toBeTruthy();
    act(() => renderer.root.findAllByType(Dropdown).filter((field) => field.props.label === 'Lĩnh vực')[1].props.onChange!(undefined as any, { key: 3, text: 'Hạ tầng' }));
    act(() => renderer.root.findAllByType(Dropdown).filter((field) => field.props.label === 'Chuyên môn (tùy chọn)')[1].props.onChange!(undefined as any, { key: 24, text: 'Cơ sở dữ liệu' }));
    const region = findDropdown(renderer, "Khu vực");
    act(() => region.props.onChange(undefined, { key: "Miền Bắc" }));
    const startDate = findDateField(renderer, "Ngày bắt đầu hiệu lực")!;
    act(() => startDate.props.onChange("25/08/2026"));

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(onSaveBatch).toHaveBeenCalledWith(expect.objectContaining({
      employeeId: 12,
      rows: [
        { domainId: 3, specializationId: 22, maxSupportLevel: "L1" },
        { domainId: 3, specializationId: 24, maxSupportLevel: "L1" },
      ],
      effectiveFrom: "2026-08-25T00:00:00.000Z",
    }));
    expect(onSaveBatch.mock.calls[0][0]).not.toHaveProperty("projectId");
    expect(onSaveBatch.mock.calls[0][0].rows[0]).not.toHaveProperty("capabilityRole");
  });

  it.each([[375, 'minmax(0, 1fr)'], [900, 'repeat(2, minmax(0, 1fr))'], [1440, 'repeat(2, minmax(0, 1fr))']])('lays out optional details at %ipx', (width, columns) => {
    mockViewportWidth = Number(width);
    const renderer = renderDialog({ item: editItem });
    expect(renderer.root.findByProps({ 'data-testid': 'capability-detail-fields' }).props.style.gridTemplateColumns).toBe(columns);
  });

  it("shows a local error when no domain is selected", async () => {
    const onSaveBatch = jest.fn();
    const renderer = renderDialog({ onSaveBatch });
    const employee = renderer.root.findByType(AdmEmployeePicker);
    act(() => employee.props.onChangeMultiple([12]));
    act(() => findDropdown(renderer, "Khu vực").props.onChange(undefined, { key: "Miền Bắc" }));
    act(() => findDateField(renderer, "Ngày bắt đầu hiệu lực")!.props.onChange("25/08/2026"));

    await save(renderer);

    expect(onSaveBatch).not.toHaveBeenCalled();
    expect(findDropdown(renderer, "Lĩnh vực").props.errorMessage).toBe("Vui lòng chọn Lĩnh vực đang hoạt động.");
  });

  it("derives Domain and omits legacy fields from an edit payload", async () => {
    const onSave = jest.fn().mockResolvedValue(true);
    const renderer = renderDialog({ item: editItem, onSave });

    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      employeeId: 12,
      specializationId: 22,
      effectiveFrom: "2026-08-25T00:00:00.000Z",
    }));
    expect(onSave.mock.calls[0][0]).toHaveProperty("domainId", 3);
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("projectId");
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("capabilityRole");
  });

  it("disables immutable identity fields when editing", () => {
    const renderer = renderDialog({ item: editItem });

    expect(renderer.root.findByType(AdmEmployeePicker).props.disabled).toBe(true);
    expect(findDropdown(renderer, "Chuyên môn (tùy chọn)").props.disabled).toBe(true);
    expect(findDropdown(renderer, "Khu vực").props.disabled).toBe(true);
  });

  it("shows local date validation when end date is before start date and prevents save", async () => {
    const onSave = jest.fn();
    const renderer = renderDialog({ item: editItem, onSave });
    const endDate = findDateField(renderer, "Ngày kết thúc hiệu lực")!;

    act(() => endDate.props.onChange("24/08/2026"));
    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(findDateField(renderer, "Ngày kết thúc hiệu lực")!.props.error)
      .toBe("Ngày kết thúc không được trước ngày bắt đầu.");
  });

  it("shows local date validation for invalid date format and prevents save", async () => {
    const onSave = jest.fn();
    const renderer = renderDialog({ item: editItem, onSave });
    const startDate = findDateField(renderer, "Ngày bắt đầu hiệu lực")!;

    act(() => startDate.props.onChange("31/02/2026"));
    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(findDateField(renderer, "Ngày bắt đầu hiệu lực")!.props.error)
      .toBe("Ngày bắt đầu hiệu lực không đúng định dạng (dd/mm/yyyy).");
  });

  it("allows clearing optional end date and saves with undefined effectiveTo", async () => {
    const onSave = jest.fn().mockResolvedValue(true);
    const renderer = renderDialog({
      item: {
        ...editItem,
        effectiveTo: "2026-12-31T00:00:00.000Z",
      },
      onSave,
    });
    const endDate = findDateField(renderer, "Ngày kết thúc hiệu lực")!;
    expect(endDate.props.value).toBe("31/12/2026");

    act(() => endDate.props.onChange(""));
    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      employeeId: 12,
      specializationId: 22,
      effectiveFrom: "2026-08-25T00:00:00.000Z",
      effectiveTo: undefined,
    }));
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

    expect(renderer.root.findByType(AdmEmployeePicker).props.employees.map((option: any) => option.id)).toContain(13);
    expect(findDropdown(renderer, "Chuyên môn (tùy chọn)").props.options.map((option: any) => option.key)).toEqual(["", 23]);
    expect(renderer.root.findByType("modal-primary-button" as any).props.disabled).toBe(false);
  });
});
