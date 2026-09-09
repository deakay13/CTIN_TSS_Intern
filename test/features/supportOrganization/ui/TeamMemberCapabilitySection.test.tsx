import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { DefaultButton, MessageBar } from "@fluentui/react";
import { MembersPicker } from "@core/ui/fields";
import { SearchableDropdown } from "@core/ui/SearchableDropdown";

let mockViewportWidth = 1440;
jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint = 768) => mockViewportWidth <= breakpoint,
}));

jest.mock("@fluentui/react", () => {
  const React = require("react");
  const component = (tag: string) => (props: any) =>
    React.createElement(tag, props, props.children);
  return {
    DefaultButton: component("default-button"),
    Dropdown: component("dropdown"),
    MessageBar: component("message-bar"),
    MessageBarType: { error: 1, warning: 2, info: 3 },
    Spinner: component("spinner"),
    SpinnerSize: { xSmall: 0 },
    Stack: component("stack"),
  };
});

jest.mock("@core/ui/fields", () => {
  const React = require("react");
  return {
    MembersPicker: (props: any) => React.createElement("members-picker", props),
  };
});

jest.mock("@core/ui/SearchableDropdown", () => {
  const React = require("react");
  return {
    SearchableDropdown: (props: any) => React.createElement("searchable-dropdown", props),
  };
});

jest.mock("@features/supportOrganization/ui/components/EmployeeCapabilityQuickCreateDialog", () => {
  const React = require("react");
  return {
    EmployeeCapabilityQuickCreateDialog: (props: any) =>
      React.createElement("employee-capability-quick-create-dialog", props),
  };
});

import { TeamMemberCapabilitySection } from "@features/supportOrganization/ui/components/TeamMemberCapabilitySection";

const employee = {
  id: "101",
  employeeId: "NV-101",
  upn: "nguyenvanan@ctin.vn",
  displayName: "Nguyễn Văn An",
  email: "nguyenvanan@ctin.vn",
  jobTitle: "Kỹ sư mạng",
  departmentId: "NET",
  departmentName: "Mạng",
  isTssAllocated: true,
  tssRole: "SupportAgent",
  status: "Active",
  region: "Miền Bắc",
  createdDate: "2026-01-01T00:00:00.000Z",
  modifiedDate: "2026-01-01T00:00:00.000Z",
};

const capabilitySnapshot = {
  employees: [{ id: 101, title: "Nguyễn Văn An", employeeCode: "NV-101", isActive: true }],
  domains: [{ id: 1, title: "Hạ tầng", isActive: true }],
  specializations: [{
    id: 11,
    code: "ROUTING",
    title: "Định tuyến mạng",
    domainId: 1,
    isActive: true,
  }],
  projects: [{ id: 9, code: "PRJ-NET", title: "Nâng cấp mạng", isActive: true }],
  capabilities: [{
    id: 501,
    capabilityKey: "EMP:101|SP:ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:9",
    employeeId: 101,
    employeeTitle: "Nguyễn Văn An",
    specializationId: 11,
    specializationTitle: "Định tuyến mạng",
    specializationCode: "ROUTING",
    domainId: 1,
    domainTitle: "Hạ tầng",
    region: "Miền Bắc",
    maxSupportLevel: "L2",
    capabilityRole: "Engineer",
    projectId: 9,
    projectCode: "PRJ-NET",
    projectTitle: "Nâng cấp mạng",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    isActive: true,
  }],
} as any;

const createViewModel = (overrides: Record<string, unknown> = {}): any => {
  const formData = {
    region: "Miền Bắc",
    primaryLeaderId: "NV-101",
    memberIds: [],
    backupIds: [],
  };
  return {
    selectedTeamId: "team-1",
    isEditing: true,
    isCapabilityLoading: false,
    capabilityErrorMessage: undefined,
    capabilitySnapshot,
    availableEmployees: [employee],
    formData,
    getEligibleEmployees: jest.fn().mockReturnValue([employee]),
    setFormData: jest.fn((patch) => Object.assign(formData, patch)),
    refreshCapabilities: jest.fn().mockResolvedValue(true),
    ...overrides,
  };
};

const renderSection = async (
  viewModel = createViewModel(),
  service: any = { create: jest.fn(), update: jest.fn(), setActive: jest.fn() },
): Promise<ReactTestRenderer> => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <TeamMemberCapabilitySection
        viewModel={viewModel}
        employeeCapabilityService={service}
        canManageCapabilities
        onChanged={jest.fn()}
      />,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
  return renderer;
};

describe("TeamMemberCapabilitySection", () => {
  afterEach(() => {
    mockViewportWidth = 1440;
  });

  it("shows all eligible employees and keeps team and capability roles distinct", async () => {
    const viewModel = createViewModel();
    const renderer = await renderSection(viewModel);

    expect(renderer.root.findByType(SearchableDropdown).props.options).toHaveLength(1);
    expect(viewModel.getEligibleEmployees).toHaveBeenLastCalledWith();
    expect(renderer.root.findAllByType(MembersPicker)
      .every((picker) => picker.props.suggestions
        .every((suggestion: any) => suggestion.id !== "NV-101"))).toBe(true);
    const text = JSON.stringify(renderer.toJSON());
    expect(text).toContain("Vai trò trong nhóm");
    expect(text).toContain("Trưởng nhóm chính");
    expect(text).toContain("Vai trò năng lực");
    expect(text).toContain("Kỹ sư");
    expect(text).toContain("Cấp hỗ trợ");
    expect(text).toContain("PRJ-NET");
  });

  it("keeps the selected leader visible when they are no longer eligible", async () => {
    const renderer = await renderSection(createViewModel({
      getEligibleEmployees: jest.fn().mockReturnValue([]),
    }));
    const leader = renderer.root.findByType(SearchableDropdown);

    expect(leader.props.value).toBe("NV-101");
    expect(leader.props.options).toEqual(expect.arrayContaining([
      expect.objectContaining({
        value: "NV-101",
        subtitle: "Đang được chọn · Không còn đủ điều kiện năng lực",
      }),
    ]));
  });

  it("opens capability creation without an implicit specialization or team region", async () => {
    const viewModel = createViewModel();
    const renderer = await renderSection(viewModel);
    const addCapability = renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Bổ sung năng lực")!;

    expect(addCapability.props.disabled).toBe(false);
    act(() => addCapability.props.onClick());

    const quickCreate = renderer.root.findByType(
      "employee-capability-quick-create-dialog" as any,
    );
    expect(quickCreate.props.initialValues).toBeUndefined();

    await act(async () => quickCreate.props.onCreated());
    expect(viewModel.refreshCapabilities).toHaveBeenCalledTimes(1);
  });

  it("updates membership draft without mutating capability records", async () => {
    const viewModel = createViewModel();
    const capabilityService = {
      create: jest.fn(),
      update: jest.fn(),
      setActive: jest.fn(),
    };
    const renderer = await renderSection(viewModel, capabilityService);
    const memberPicker = renderer.root.findAllByType(MembersPicker)
      .find((picker) => picker.props.label === "Thành viên chính")!;

    act(() => memberPicker.props.onChange([{ id: "NV-101" }]));

    expect(viewModel.setFormData).toHaveBeenCalledWith({
      memberIds: ["NV-101"],
      backupIds: [],
    });
    expect(capabilityService.create).not.toHaveBeenCalled();
    expect(capabilityService.update).not.toHaveBeenCalled();
    expect(capabilityService.setActive).not.toHaveBeenCalled();
  });

  it("fails closed with a capability retry action and keeps the draft", async () => {
    const viewModel = createViewModel({
      capabilitySnapshot: undefined,
      capabilityErrorMessage: "Mất kết nối",
      getEligibleEmployees: jest.fn().mockReturnValue([]),
    });
    const renderer = await renderSection(viewModel);
    const warning = renderer.root.findAllByType(MessageBar)
      .find((bar) => bar.props.role === "status");
    const retry = renderer.root.findAllByType(DefaultButton)
      .find((button) => button.props.text === "Thử lại");

    expect(warning).toBeTruthy();
    expect(retry).toBeTruthy();
    await act(async () => retry?.props.onClick());
    expect(viewModel.refreshCapabilities).toHaveBeenCalledTimes(1);
    expect(viewModel.formData.primaryLeaderId).toBe("NV-101");
  });

  it.each([
    [375, "minmax(0, 1fr)"],
    [900, "repeat(2, minmax(0, 1fr))"],
    [1440, "repeat(2, minmax(0, 1fr))"],
  ])("keeps the capability summary responsive without filter controls at %ipx", async (width, columns) => {
    mockViewportWidth = width;
    const renderer = await renderSection();
    expect(renderer.root.findAllByType("dropdown" as any)).toHaveLength(0);
    expect(renderer.root.findByProps({
      "data-testid": "team-member-capability-summary",
    }).props.style.gridTemplateColumns).toBe(columns);
  });
});
