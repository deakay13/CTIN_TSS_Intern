import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicket } from "@features/tickets/models/ITicket";
import type { IAssignmentFormValues } from "@features/tickets/viewmodels/useTicketAssignmentVM";
import { TicketAssignmentStep } from "@features/tickets/components/TicketActionPanel/TicketAssignmentStep";

const mockUseTicketAssignmentVM = jest.fn();
const mockUseTicketScopeRecommendationVM = jest.fn();
const mockUseTicketRoutingTaxonomyVM = jest.fn();
const mockAssignmentVmResult: any = {
  values: { assignedTeamId: "", primaryAssigneeId: "", collaboratorIds: [], teamChangeReason: "" },
  errors: {},
  isSubmitting: false,
  isTeamChanged: false,
  isValidToSubmit: false,
  filteredTeamMembers: [],
  availableCollaborators: [],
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

jest.mock("@features/tickets/components/TicketActionPanel/TicketMemberWorkloadCard", () => ({
  TicketMemberWorkloadCard: () => null,
}));

jest.mock("@features/tickets/viewmodels/useTicketAssignmentVM", () => ({
  useTicketAssignmentVM: (...args: unknown[]) => {
    mockUseTicketAssignmentVM(...args);
    return mockAssignmentVmResult;
  },
}));

jest.mock("@features/tickets/viewmodels/useTicketScopeRecommendationVM", () => ({
  useTicketScopeRecommendationVM: (...args: unknown[]) => {
    mockUseTicketScopeRecommendationVM(...args);
    return {
      recommendation: undefined,
      suggestedMember: undefined,
      isLoading: false,
      error: undefined,
      retry: jest.fn(),
    };
  },
}));

jest.mock("@features/tickets/viewmodels/useTicketRoutingTaxonomyVM", () => ({
  useTicketRoutingTaxonomyVM: (...args: unknown[]) => {
    mockUseTicketRoutingTaxonomyVM(...args);
    return {
      taxonomy: {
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
      },
      isLoading: false,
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
  beforeEach(() => {
    mockUseTicketAssignmentVM.mockClear();
    mockUseTicketScopeRecommendationVM.mockClear();
    mockUseTicketRoutingTaxonomyVM.mockClear();
    mockAssignmentVmResult.updateField.mockClear();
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

  it("shows Region and Specialization only, then forwards the inferred Domain to ADM", () => {
    const onSubmitAssignment = jest.fn<void, [IAssignmentFormValues]>();
    let renderer: ReturnType<typeof create>;

    act(() => {
      renderer = create(
        <TicketAssignmentStep
          ticket={ticket}
          availableTeams={[]}
          routingAdapter={{} as any}
          routingContext={{ region: "Miền Nam" }}
          onBackToTriage={jest.fn()}
          onSubmitAssignment={onSubmitAssignment}
        />,
      );
    });

    const dropdowns = renderer!.root.findAll((node) => (node.type as unknown) === "dropdown-field");
    expect(dropdowns.map((field) => field.props.label)).toEqual([
      "Khu vực Ticket",
      "Chuyên môn Ticket",
      "Nhóm xử lý chính",
      "Người xử lý chính",
    ]);
    expect(dropdowns.some((field) => field.props.label === "Lĩnh vực Ticket")).toBe(false);

    const primaryAssigneeField = dropdowns.find((field) => field.props.label === "Người xử lý chính");
    expect(primaryAssigneeField).toBeDefined();
    expect(primaryAssigneeField?.props.placeholder).toBe("Chọn người xử lý chính...");
    expect(primaryAssigneeField?.props.disabled).not.toBe(true);
    expect(primaryAssigneeField?.props.options).toEqual([
      { value: "agent@ctin.vn", label: "Agent (agent@ctin.vn)" },
    ]);

    act(() => {
      primaryAssigneeField?.props.onChange("agent@ctin.vn");
    });
    expect(mockAssignmentVmResult.updateField).toHaveBeenCalledWith("primaryAssigneeId", "agent@ctin.vn");

    const formGrid = renderer!.root.findAll((node) => node.props.className === "formGrid")[0];
    expect(formGrid.findAll((node) => (node.type as unknown) === "dropdown-field").map((field) => field.props.label)).toEqual([
      "Khu vực Ticket",
      "Chuyên môn Ticket",
      "Nhóm xử lý chính",
      "Người xử lý chính",
    ]);

    const triageCard = renderer!.root.findAll((node) => node.props.className === "triageStepCard")[0];
    const directChildClassNames = triageCard.children
      .filter((child) => typeof child !== "string")
      .map((child) => (child as any).props.className);
    expect(directChildClassNames.indexOf("admRecommendationBox"))
      .toBeGreaterThan(directChildClassNames.indexOf("formGrid"));

    const specializationField = dropdowns.find((field) => field.props.label === "Chuyên môn Ticket");
    expect(specializationField?.props.options).toEqual([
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
      (node) => (node.type as unknown) === "dropdown-field" && node.props.label === "Người xử lý chính",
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
      (node) => (node.type as unknown) === "dropdown-field" && node.props.label === "Người xử lý chính",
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
});
