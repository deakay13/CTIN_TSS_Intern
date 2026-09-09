import * as React from "react";
import { act, create as createRenderer } from "react-test-renderer";

import type { ITicket } from "@features/tickets/models/ITicket";
import type { IAssignmentFormValues } from "@features/tickets/viewmodels/useTicketAssignmentVM";
import { TicketAssignmentStep } from "@features/tickets/components/TicketActionPanel/TicketAssignmentStep";
import { readFileSync } from 'fs';
import { resolve } from 'path';

const mountedRenderers: ReturnType<typeof createRenderer>[] = [];
const create = (...args: Parameters<typeof createRenderer>): ReturnType<typeof createRenderer> => {
  const renderer = createRenderer(...args);
  mountedRenderers.push(renderer);
  return renderer;
};
afterEach(() => { act(() => mountedRenderers.splice(0).forEach((renderer) => renderer.unmount())); });

const mockUseTicketAssignmentVM = jest.fn();
const mockUseTicketScopeRecommendationVM = jest.fn();
const mockUseTicketRoutingTaxonomyVM = jest.fn();
const mockRoutingResult: any = {
  recommendation: undefined,
  suggestedMember: undefined,
  isLoading: false,
  error: undefined,
  retry: jest.fn(),
};
let mockTaxonomyIsLoading = false;
let mockTaxonomyAvailable = true;
const mockAssignmentVmResult: any = {
  values: { assignedTeamId: "", primaryAssigneeId: "", collaboratorIds: [], teamChangeReason: "" },
  errors: {},
  isSubmitting: false,
  isTeamChanged: false,
  isValidToSubmit: false,
  filteredTeamMembers: [],
  availableCollaborators: [],
  resetAssignmentForRoutingChange: jest.fn(),
  updateField: jest.fn(),
  submitAssignment: jest.fn(),
};

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return {
    ActionButton: (props: unknown) => ReactRenderer.createElement("action-button", props),
  };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    DropdownField: (props: unknown) => ReactRenderer.createElement("dropdown-field", props),
  };
});

jest.mock("@core/ui/fields/CustomTextField", () => {
  const ReactRenderer = require("react");
  return {
    __esModule: true,
    default: (props: unknown) => ReactRenderer.createElement("custom-text-field", props),
  };
});

jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return {
    InlineAlert: (props: unknown) => ReactRenderer.createElement("inline-alert", props),
  };
});

jest.mock("@core/ui/Modal", () => {
  const ReactRenderer = require("react");
  return {
    Modal: (props: { children?: React.ReactNode }) => ReactRenderer.createElement("modal", props, props.children),
  };
});

jest.mock("@features/tickets/components/TicketActionPanel/TicketMemberWorkloadCard", () => {
  const ReactRenderer = require('react');
  return { TicketMemberWorkloadCard: (props: unknown) => ReactRenderer.createElement('workload-card', props) };
});

jest.mock("@features/tickets/viewmodels/useTicketAssignmentVM", () => ({
  useTicketAssignmentVM: (...args: unknown[]) => {
    mockUseTicketAssignmentVM(...args);
    return mockAssignmentVmResult;
  },
}));

jest.mock("@features/tickets/viewmodels/useTicketScopeRecommendationVM", () => ({
  useTicketScopeRecommendationVM: (...args: unknown[]) => {
    mockUseTicketScopeRecommendationVM(...args);
    return mockRoutingResult;
  },
}));

jest.mock("@features/tickets/viewmodels/useTicketRoutingTaxonomyVM", () => ({
  useTicketRoutingTaxonomyVM: (...args: unknown[]) => {
    mockUseTicketRoutingTaxonomyVM(...args);
    return {
      taxonomy: mockTaxonomyAvailable ? {
        regions: [{ value: "Miền Nam", label: "Miền Nam" }],
        domains: [{ id: 1, value: "INFRA", label: "Hạ tầng" }],
        specializations: [
          {
            id: 11,
            value: "NET-DCN",
            label: "Data Center Network",
            domainValue: "INFRA",
            domainLabel: "Hạ tầng",
          },
          {
            id: 12,
            value: "SYS-SRV-OS",
            label: "System/Server/OS",
            domainValue: "INFRA",
            domainLabel: "Hạ tầng",
          },
        ],
      } : undefined,
      isLoading: mockTaxonomyIsLoading,
      error: undefined,
      retry: jest.fn(),
    };
  },
}));

const ticket = {
  id: 42,
  ticketNumber: "TSS-202608-0042",
  source: "Portal",
  status: "Assigned",
  summary: "Kiểm tra định tuyến",
  requesterEmail: "requester@ctin.vn",
} as ITicket;

describe("TicketAssignmentStep", () => {
  it.each([375, 768, 900, 1024, 1440])('keeps both entry modes in the responsive form grid at %s px (structure/CSS checkpoint)', (width) => {
    const scss = readFileSync(resolve(process.cwd(), 'src/features/tickets/styles/TicketActionPanel.module.scss'), 'utf8');
    const baseGrid = scss.match(/\.formGrid\s*\{([^}]+)\}/)?.[1] || '';
    const mobileGrid = scss.match(/@media\s*\(max-width:\s*768px\)\s*\{\s*\.formGrid\s*\{([^}]+)\}/)?.[1] || '';
    expect(width <= 768 ? mobileGrid : baseGrid).toContain(width <= 768 ? 'grid-template-columns: minmax(0, 1fr)' : 'grid-template-columns: repeat(2, minmax(0, 1fr))');
    mockAssignmentVmResult.values = { assignedTeamId: '', primaryAssigneeId: '', collaboratorIds: [] };
    let renderer!: ReturnType<typeof create>;
    const form = <TicketAssignmentStep ticket={ticket} availableTeams={[{ value: '7', label: 'Nhóm 7' }]}
      routingContext={{}} onBackToTriage={jest.fn()} onSubmitAssignment={jest.fn()} />;
    act(() => { renderer = create(form); });
    const labels = (): string[] => renderer.root.findAll((node) => (node.type as unknown) === 'dropdown-field' || (node.type as unknown) === 'custom-text-field')
      .map((node) => node.props.label);
    expect(labels()).toEqual(['Lĩnh vực', 'Chuyên môn (tùy chọn)', 'Công nghệ (tùy chọn)', 'Nhóm phụ trách', 'Nhân viên phụ trách']);
    const gridBefore = renderer.root.findAll((node) => node.props.className === 'formGrid')[0];
    const pairedFields = gridBefore.children.filter((child) => typeof child !== 'string' && child.props.className === 'fieldBlock')
      .flatMap((child: any) => child.findAll((node: any) => node.type === 'dropdown-field' || node.type === 'custom-text-field').map((node: any) => node.props.label));
    expect(pairedFields).toEqual(['Chuyên môn (tùy chọn)', 'Công nghệ (tùy chọn)', 'Nhóm phụ trách', 'Nhân viên phụ trách']);
    const fullWidthFields = gridBefore.children.filter((child) => typeof child !== 'string' && child.props.className === 'fullWidth')
      .flatMap((child: any) => child.findAll((node: any) => node.type === 'dropdown-field' || node.type === 'custom-text-field').map((node: any) => node.props.label));
    expect(fullWidthFields).toEqual(['Lĩnh vực']);
    const expectRegionPlaceholders = (): void => {
      const supportRow = renderer.root.findAll((node) => node.props.className === 'formGrid')[0].children
        .filter((child) => typeof child !== 'string').slice(-2) as any[];
      expect(supportRow.map((field) => field.props.className)).toEqual(['fieldBlock', 'fieldBlock']);
      expect(supportRow[0].findAll((node: any) => node.props.className === 'staticRegionText'
        && node.props.role === 'status')).toHaveLength(1);
      expect(supportRow[1].findAll((node: any) => node.props.className === 'staticRegionText'
        && node.props.role === 'status')).toHaveLength(1);
      expect(supportRow[1].findAll((node: any) => node.props.className === 'collaboratorBox')).toHaveLength(0);
    };
    const expectRegionBesideCollaborators = (): void => {
      const supportRow = renderer.root.findAll((node) => node.props.className === 'formGrid')[0].children
        .filter((child) => typeof child !== 'string').slice(-2) as any[];
      expect(supportRow.map((field) => field.props.className)).toEqual(['fieldBlock', 'fieldBlock']);
      expect(supportRow[0].findAll((node: any) => node.props.className === 'staticRegionText'
        && node.props.role === 'status')).toHaveLength(1);
      expect(supportRow[1].findAll((node: any) => node.props.className === 'collaboratorBox')).toHaveLength(1);
    };
    expectRegionPlaceholders();
    const mode = renderer.root.findByType(require('@fluentui/react').ChoiceGroup);
    expect(mode.props.options.map((option: any) => option.text)).toEqual(['Theo lĩnh vực', 'Theo nhân viên']);
    act(() => mode.props.onChange(undefined, { key: 'employee' }));
    const grid = renderer.root.findAll((node) => node.props.className === 'formGrid')[0];
    const fields = grid.findAll((node) => (node.type as unknown) === 'dropdown-field');
    expect(fields.map((node) => node.props.label)).toEqual(['Tìm nhân viên']);
    expect(renderer.root.findAll((node) => node.props.className === 'collaboratorBox')).toHaveLength(0);
    expect(renderer.root.findAll((node) => (node.type as unknown) === 'workload-card')).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props.className === 'admRecommendationBox')).toHaveLength(0);
    expect(grid.findAll((node) => node.props.className === 'fullWidth')
      .some((node) => node.findAll((child) => (child.type as unknown) === 'dropdown-field'
        && child.props.label === 'Tìm nhân viên').length > 0)).toBe(true);
    const employeeField = fields.find((node) => node.props.label === 'Tìm nhân viên');
    act(() => employeeField?.props.onChange('agent@ctin.vn'));
    expect(labels()).toEqual(['Tìm nhân viên', 'Nhóm phụ trách', 'Lĩnh vực', 'Chuyên môn (tùy chọn)', 'Công nghệ (tùy chọn)']);
    expect(renderer.root.findAll((node) => node.props.className === 'collaboratorBox')).toHaveLength(0);
    expect(renderer.root.findAll((node) => (node.type as unknown) === 'workload-card')).toHaveLength(0);
    act(() => {
      mockAssignmentVmResult.values = { assignedTeamId: '7', primaryAssigneeId: 'agent@ctin.vn', collaboratorIds: [] };
      renderer.update(React.cloneElement(form));
    });
    expect(renderer.root.findAll((node) => node.props.className === 'collaboratorBox')).toHaveLength(1);
    expect(renderer.root.findAll((node) => (node.type as unknown) === 'workload-card')).toHaveLength(1);
    expectRegionBesideCollaborators();
    act(() => employeeField?.props.onChange(''));
    expect(labels()).toEqual(['Tìm nhân viên']);
    expect(renderer.root.findAll((node) => (node.type as unknown) === 'workload-card')).toHaveLength(0);
    act(() => renderer.unmount());
  });
  beforeEach(() => {
    mockUseTicketAssignmentVM.mockClear();
    mockUseTicketScopeRecommendationVM.mockClear();
    mockUseTicketRoutingTaxonomyVM.mockClear();
    mockTaxonomyIsLoading = false;
    mockTaxonomyAvailable = true;
    mockRoutingResult.recommendation = undefined;
    mockRoutingResult.suggestedMember = undefined;
    mockRoutingResult.isLoading = false;
    mockRoutingResult.error = undefined;
    mockRoutingResult.retry.mockClear();
    mockAssignmentVmResult.resetAssignmentForRoutingChange.mockClear();
    mockAssignmentVmResult.updateField.mockClear();
    mockAssignmentVmResult.isValidToSubmit = false;
    mockAssignmentVmResult.values = { assignedTeamId: "7", primaryAssigneeId: "", collaboratorIds: [], teamChangeReason: "" };
    mockAssignmentVmResult.filteredTeamMembers = [{
      userId: "agent@ctin.vn",
      userName: "Agent",
      userEmail: "agent@ctin.vn",
      activeTicketCount: 2,
      teamId: 7,
      isActive: true,
    }];
    mockAssignmentVmResult.availableCollaborators = [];
  });

  it("shows required Domain and forwards the inferred parent when selecting Specialization directly", () => {
    const onSubmitAssignment = jest.fn<void, [IAssignmentFormValues]>();
    mockAssignmentVmResult.values.primaryAssigneeId = "agent@ctin.vn";
    mockAssignmentVmResult.isValidToSubmit = true;
    let renderer: ReturnType<typeof create>;

    act(() => {
      renderer = create(
        <TicketAssignmentStep
          ticket={ticket}
          availableTeams={[{ value: "7", label: "Nhóm 7" }]}
          routingAdapter={{} as any}
          routingContext={{ region: "Miền Nam" }}
          onBackToTriage={jest.fn()}
          onSubmitAssignment={onSubmitAssignment}
        />,
      );
    });

    const fields = renderer!.root.findAll((node) => (node.type as unknown) === "dropdown-field" || (node.type as unknown) === "custom-text-field");
    expect(fields.map((field) => field.props.label)).toEqual([
      "Lĩnh vực",
      "Chuyên môn (tùy chọn)",
      "Công nghệ (tùy chọn)",
      "Nhóm phụ trách",
      "Nhân viên phụ trách",
    ]);
    const staticRegion = renderer!.root.findAll((node) => node.props.className === "staticRegionText");
    expect(staticRegion).toHaveLength(1);
    expect(staticRegion[0].props.role).toBe("status");
    expect(fields.find((field) => field.props.label === "Lĩnh vực")?.props.required).toBe(true);

    const primaryAssigneeField = fields.find((field) => field.props.label === "Nhân viên phụ trách");
    expect(primaryAssigneeField).toBeDefined();
    expect(primaryAssigneeField?.props.placeholder).toBe("Chọn nhân viên phụ trách...");
    expect(primaryAssigneeField?.props.disabled).not.toBe(true);
    expect(primaryAssigneeField?.props.options).toEqual([
      { value: "agent@ctin.vn", label: "Agent (agent@ctin.vn)" },
    ]);

    act(() => {
      primaryAssigneeField?.props.onChange("agent@ctin.vn");
    });
    expect(mockAssignmentVmResult.updateField).toHaveBeenCalledWith("primaryAssigneeId", "agent@ctin.vn");

    const formGrid = renderer!.root.findAll((node) => node.props.className === "formGrid")[0];
    expect(formGrid.findAll((node) => (node.type as unknown) === "dropdown-field" || (node.type as unknown) === "custom-text-field").map((field) => field.props.label)).toEqual([
      "Lĩnh vực",
      "Chuyên môn (tùy chọn)",
      "Công nghệ (tùy chọn)",
      "Nhóm phụ trách",
      "Nhân viên phụ trách",
    ]);

    const triageCard = renderer!.root.findAll((node) => node.props.className === "triageStepCard")[0];
    const directChildClassNames = triageCard.children
      .filter((child) => typeof child !== "string")
      .map((child) => (child as any).props.className);
    expect(directChildClassNames.findIndex((className) => className?.split(' ').includes("admRecommendationBox")))
      .toBeGreaterThan(directChildClassNames.indexOf("formGrid"));

    const specializationField = fields.find((field) => field.props.label === "Chuyên môn (tùy chọn)");
    expect(specializationField?.props.options).toEqual([
      { value: "", label: "Không lọc chuyên môn" },
      { value: "NET-DCN", label: "Data Center Network (NET-DCN)" },
      { value: "SYS-SRV-OS", label: "System/Server/OS (SYS-SRV-OS)" },
    ]);

    act(() => {
      specializationField?.props.onChange("SYS-SRV-OS");
    });

    const routingCalls = mockUseTicketScopeRecommendationVM.mock.calls;
    const latestRoutingInput = routingCalls[routingCalls.length - 1][0] as { routingContext: Record<string, string> };
    expect(latestRoutingInput.routingContext).toMatchObject({
      region: "Miền Nam",
      domainKey: "INFRA",
      specializationKey: "SYS-SRV-OS",
    });

    const assignmentInputs = mockUseTicketAssignmentVM.mock.calls;
    const latestAssignmentInput = assignmentInputs[assignmentInputs.length - 1][0] as {
      onSubmitAssignment(values: IAssignmentFormValues): void;
    };
    latestAssignmentInput.onSubmitAssignment({
      assignedTeamId: 7,
      primaryAssigneeId: "agent@ctin.vn",
      collaboratorIds: [],
    });
    expect(onSubmitAssignment).toHaveBeenCalledWith(expect.objectContaining({
      routingRegion: "Miền Nam",
      routingDomainKey: "INFRA",
      routingSpecializationKey: "SYS-SRV-OS",
    }));
  });

  it("uses a member option instead of a free-text email input", () => {
    mockAssignmentVmResult.filteredTeamMembers = [{
      userId: "leader@ctin.vn",
      userName: "Trưởng nhóm",
      userEmail: "leader@ctin.vn",
      roleInTeam: "PrimaryLeader",
      activeTicketCount: 0,
      teamId: 7,
      isActive: true,
    }];
    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[{ value: "7", label: "Team 7" }]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const primaryAssigneeField = renderer.root.findAll(
      (node) => (node.type as unknown) === "dropdown-field" && node.props.label === "Nhân viên phụ trách",
    )[0];
    expect(renderer.root.findAll((node) => node.props["data-testid"] === "primary-assignee-input")).toHaveLength(0);
    expect(primaryAssigneeField.props.options).toEqual([{
      value: "leader@ctin.vn",
      label: "Trưởng nhóm (leader@ctin.vn) · Trưởng nhóm",
    }]);

    act(() => {
      primaryAssigneeField.props.onChange("leader@ctin.vn");
    });

    expect(mockAssignmentVmResult.updateField).toHaveBeenCalledWith("primaryAssigneeId", "leader@ctin.vn");
  });

  it("keeps the primary assignee dropdown enabled before a Team is selected", () => {
    mockAssignmentVmResult.values = {
      assignedTeamId: "",
      primaryAssigneeId: "",
      collaboratorIds: [],
      teamChangeReason: "",
    };
    mockAssignmentVmResult.filteredTeamMembers = [];

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const primaryAssigneeField = renderer.root.findAll(
      (node) => (node.type as unknown) === "dropdown-field" && node.props.label === "Nhân viên phụ trách",
    )[0];
    expect(primaryAssigneeField.props.disabled).not.toBe(true);
  });

  it("renders remaining Team members as collaborators and persists their email identity", () => {
    mockAssignmentVmResult.values = {
      assignedTeamId: "7",
      primaryAssigneeId: "agent@ctin.vn",
      collaboratorIds: [],
      teamChangeReason: "",
    };
    mockAssignmentVmResult.availableCollaborators = [{
      userId: 502,
      userName: "Support khác chuyên môn",
      userEmail: "support@ctin.vn",
      activeTicketCount: 0,
      teamId: 7,
      isActive: true,
    }];

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[{ value: "7", label: "Team 7" }]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const checkbox = renderer.root.findAll(
      (node) => node.type === "input" && node.props.type === "checkbox",
    )[0];
    expect(checkbox).toBeDefined();

    act(() => { checkbox.props.onChange({ target: { checked: true } }); });

    expect(mockAssignmentVmResult.updateField).toHaveBeenCalledWith(
      "collaboratorIds",
      ["support@ctin.vn"],
    );
  });

  it("shows eligible teams and preserves assignment for revalidation when specialization changes", () => {
    mockAssignmentVmResult.values = {
      assignedTeamId: "7",
      primaryAssigneeId: "agent@ctin.vn",
      collaboratorIds: [],
      teamChangeReason: "",
    };
    mockRoutingResult.recommendation = {
      suggestedTeam: {
        teamId: 7,
        teamCode: "TEAM-7",
        teamName: "Team 7",
        totalScore: 10,
        highestPriority: 20,
        matchReasons: [],
        eligibleMemberIds: ["agent@ctin.vn"],
        eligibleMemberCount: 1,
      },
      rankedTeams: [
        {
          teamId: 7,
          teamCode: "TEAM-7",
          teamName: "Team 7",
          totalScore: 10,
          highestPriority: 20,
          matchReasons: [],
          eligibleMemberIds: ["agent@ctin.vn"],
          eligibleMemberCount: 1,
        },
        {
          teamId: 8,
          teamCode: "TEAM-8",
          teamName: "Team 8",
          totalScore: 5,
          highestPriority: 30,
          matchReasons: [],
          eligibleMemberIds: [],
          eligibleMemberCount: 0,
        },
      ],
      isConflict: false,
      requiresManualDispatch: false,
    };

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[
          { value: "7", label: "Team 7" },
          { value: "8", label: "Team 8" },
        ]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam", domainKey: "INFRA", specializationKey: "NET-DCN" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const dropdowns = renderer.root.findAll((node) => (node.type as unknown) === "dropdown-field");
    const teamField = dropdowns.find((field) => field.props.label === "Nhóm phụ trách");
    expect(teamField?.props.options.map((option: { value: string }) => option.value)).toEqual(["7"]);

    const regionText = renderer.root.findAll((node) => node.props.className === "staticRegionText")[0];
    const specializationField = dropdowns.find((field) => field.props.label === "Chuyên môn (tùy chọn)");
    expect(regionText).toBeDefined();
    expect(regionText.props.role).toBe("status");
    act(() => { specializationField?.props.onChange("SYS-SRV-OS"); });

    expect(mockAssignmentVmResult.resetAssignmentForRoutingChange).not.toHaveBeenCalled();
  });

  it("states the number of equally suitable teams and leaves member selection available for manual dispatch", () => {
    mockAssignmentVmResult.values = {
      assignedTeamId: "7",
      primaryAssigneeId: "agent@ctin.vn",
      collaboratorIds: [],
      teamChangeReason: "",
    };
    mockAssignmentVmResult.filteredTeamMembers = [{
      userId: "agent@ctin.vn",
      userName: "Agent",
      userEmail: "agent@ctin.vn",
      activeTicketCount: 0,
      teamId: 7,
      isActive: true,
    }];
    mockRoutingResult.recommendation = {
      rankedTeams: [{
        teamId: 7,
        teamCode: "TEAM-7",
        teamName: "Team 7",
        totalScore: 0,
        highestPriority: 99,
        matchReasons: [],
        eligibleMemberIds: [],
        eligibleMemberCount: 0,
      }, {
        teamId: 8,
        teamCode: "TEAM-8",
        teamName: "Team 8",
        totalScore: 0,
        highestPriority: 99,
        matchReasons: [],
        eligibleMemberIds: [],
        eligibleMemberCount: 0,
      }],
      isConflict: true,
      requiresManualDispatch: true,
      conflictReason: "Phát hiện mâu thuẫn đồng hạng: Team 7 (TEAM-7) và Team 8 (TEAM-8) cùng 0đ và độ ưu tiên 9007199254740991.",
    };

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam", domainKey: "INFRA", specializationKey: "NET-DCN" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const teamField = renderer.root.findAll(
      (node) => (node.type as unknown) === "dropdown-field" && node.props.label === "Nhóm phụ trách",
    )[0];
    expect(teamField.props.options).toEqual([
      { value: "7", label: "Team 7 (TEAM-7)" },
      { value: "8", label: "Team 8 (TEAM-8)" },
    ]);

    const heading = renderer.root.findAll((node) => node.type === "strong")
      .find((node) => node.children.join("") === "Cần chọn nhóm hỗ trợ");
    const conflictAlert = renderer.root.findAll((node) => (node.type as unknown) === "inline-alert")
      .find((node) => node.props.type === "warning");
    expect(heading).toBeDefined();
    expect(conflictAlert?.props.message).toBe(
      "Hệ thống tìm thấy 2 nhóm có mức độ phù hợp tương đương. Vui lòng chọn một nhóm phụ trách để tiếp tục phân công.",
    );
    expect(conflictAlert?.props.message).not.toContain("Team 7");
    expect(conflictAlert?.props.message).not.toContain("9007199254740991");
    expect(conflictAlert?.props.message).not.toContain("0đ");

    const assignmentCall = mockUseTicketAssignmentVM.mock.calls[mockUseTicketAssignmentVM.mock.calls.length - 1][0] as {
      enforceRoutingEligibility?: boolean;
    };
    expect(assignmentCall.enforceRoutingEligibility).toBe(false);
  });

  it("keeps routing selectors enabled while the taxonomy is loading", () => {
    mockTaxonomyIsLoading = true;
    mockTaxonomyAvailable = false;

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const dropdowns = renderer.root.findAll((node) => (node.type as unknown) === "dropdown-field");
    const regionText = renderer.root.findAll((node) => node.props.className === "staticRegionText")[0];
    const specializationField = dropdowns.find((field) => field.props.label === "Chuyên môn (tùy chọn)");

    expect(regionText).toBeDefined();
    expect(regionText.props.role).toBe("status");
    expect(regionText.children).toContain("Đang tải khu vực hỗ trợ...");
    expect(specializationField?.props.disabled).toBe(false);
    expect(specializationField?.props.placeholder).toBe("Đang tải chuyên môn...");
  });

  it("requires Domain for an OutOfScope Ticket while keeping secondary criteria optional", () => {
    mockAssignmentVmResult.values = {
      assignedTeamId: "7",
      primaryAssigneeId: "agent@ctin.vn",
      collaboratorIds: [],
      teamChangeReason: "",
    };
    mockAssignmentVmResult.isValidToSubmit = true;
    const outOfScopeTicket = {
      ...ticket,
      status: "Triage",
      scopeStatus: "OutOfScope",
      scopeResolutionState: "OutOfScope",
      supportProjectId: undefined,
      customerId: undefined,
    } as ITicket;

    const renderer = create(
      <TicketAssignmentStep
        ticket={outOfScopeTicket}
        availableTeams={[{ value: "7", label: "Team 7" }]}
        routingAdapter={{} as any}
        routingContext={{}}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const dropdownLabels = renderer.root
      .findAll((node) => (node.type as unknown) === "dropdown-field" || (node.type as unknown) === "custom-text-field")
      .map((field) => field.props.label);
    expect(dropdownLabels).toEqual(["Lĩnh vực", "Chuyên môn (tùy chọn)", "Công nghệ (tùy chọn)", "Nhóm phụ trách", "Nhân viên phụ trách"]);
    const optionalFields = renderer.root.findAll((node) => (node.type as unknown) === "dropdown-field")
      .filter((field) => ["Chuyên môn (tùy chọn)", "Công nghệ (tùy chọn)"].includes(field.props.label));
    expect(optionalFields.every((field) => !field.props.required)).toBe(true);
    expect(renderer.root.findAll((node) => (node.type as unknown) === "inline-alert")
      .some((alert) => alert.props.message.includes("Phiếu ngoài phạm vi vẫn cần chọn Lĩnh vực"))).toBe(true);
    expect(renderer.root.findAll((node) => (node.type as unknown) === "action-button")
      .find((button) => button.props.iconName === "AddGroup")?.props.disabled).toBe(true);
    expect(mockUseTicketRoutingTaxonomyVM).toHaveBeenCalledWith({ routingAdapter: expect.any(Object) });
    const routingCalls = mockUseTicketScopeRecommendationVM.mock.calls;
    expect(routingCalls[routingCalls.length - 1][0]).toEqual(expect.objectContaining({
      isRoutingContextReady: false,
    }));
  });

  it("renders recommendation with details/summary disclosure and deduplicated reasons without scores or priority numbers", () => {
    mockAssignmentVmResult.values = { assignedTeamId: "7", primaryAssigneeId: "", collaboratorIds: [], teamChangeReason: "" };
    mockRoutingResult.recommendation = {
      suggestedTeam: {
        teamId: 7,
        teamCode: "TEAM-7",
        teamName: "Team 7",
        totalScore: 95,
        highestPriority: 10,
        matchReasons: ["Hạ tầng mạng khớp", "Hạ tầng mạng khớp", "Khu vực Miền Nam"],
        eligibleMemberIds: [1, 2],
        eligibleMemberCount: 2,
      },
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: false,
    };

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[{ value: "7", label: "Team 7" }]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam", domainKey: "INFRA" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const recBox = renderer.root.findAll((node) => node.props.className === "admRecommendationBox")[0];
    expect(recBox).toBeDefined();

    // Raw score and priority must NOT be rendered
    const recText = JSON.stringify(renderer.toJSON());
    expect(recText).not.toContain("Điểm 95");
    expect(recText).not.toContain("Ưu tiên 10");

    // Eligible member count is displayed
    const recMeta = recBox.findAll((node) => node.props.className === "recommendMeta")[0];
    expect(recMeta).toBeDefined();
    expect(recMeta.children.join("")).toBe("2 nhân sự phù hợp");

    // Collapsible details/summary disclosure
    const details = recBox.findAll((node) => node.type === "details")[0];
    expect(details).toBeDefined();
    expect(details.props.className).toBe("recommendDetails");

    const summary = details.findAll((node) => node.type === "summary")[0];
    expect(summary.props.className).toBe("recommendSummary");
    expect(summary.children).toContain("Xem lý do gợi ý");

    // Deduplicated reasons
    const listItems = details.findAll((node) => node.type === "li");
    const reasons = listItems.map((li) => li.children[0]);
    expect(reasons).toEqual(["Hạ tầng mạng khớp", "Khu vực Miền Nam"]);
  });

  it("renders source scope badge near filter heading and omits duplicate h5 stepper header", () => {
    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[{ value: "7", label: "Team 7" }]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam", domainKey: "INFRA" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    // Source ticket scope badge
    const badge = renderer.root.findAll((node) => node.props.className === "ticketScopeBadge")[0];
    expect(badge).toBeDefined();
    expect(badge.children).toContain("Phạm vi phiếu: ");
    expect(badge.children).toContain("Miền Nam");

    // Stepper header duplicate h5 must be absent
    const h5Headers = renderer.root.findAll((node) => node.type === "h5");
    expect(h5Headers).toHaveLength(0);
    expect(JSON.stringify(renderer.toJSON())).not.toContain("2. Phân bổ nhân sự");

    // Outer step content box has assignmentStepBox class
    const stepBoxes = renderer.root.findAll((node) => typeof node.props.className === "string" && node.props.className.includes("assignmentStepBox"));
    expect(stepBoxes.length).toBeGreaterThan(0);
  });

  it("renders footer with assignmentFooter structure and blocking reason with role status", () => {
    mockAssignmentVmResult.values = { assignedTeamId: "7", primaryAssigneeId: "", collaboratorIds: [], teamChangeReason: "" };
    mockAssignmentVmResult.isValidToSubmit = false;

    const renderer = create(
      <TicketAssignmentStep
        ticket={ticket}
        availableTeams={[{ value: "7", label: "Team 7" }]}
        routingAdapter={{} as any}
        routingContext={{ region: "Miền Nam", domainKey: "INFRA" }}
        onBackToTriage={jest.fn()}
        onSubmitAssignment={jest.fn()}
      />,
    );

    const footer = renderer.root.findAll((node) => typeof node.props.className === "string" && node.props.className.includes("assignmentFooter"))[0];
    expect(footer).toBeDefined();

    const blockingEl = footer.findAll((node) => node.props.className === "assignmentBlockingReason")[0];
    expect(blockingEl).toBeDefined();
    expect(blockingEl.props.role).toBe("status");

    const actions = footer.findAll((node) => node.props.className === "assignmentFooterActions")[0];
    expect(actions).toBeDefined();
  });
});
