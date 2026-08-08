import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/SidePanel", () => {
  const ReactRenderer = require("react");
  return { SidePanel: (props: { children?: React.ReactNode }) => ReactRenderer.createElement("side-panel", null, props.children) };
});
jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return { InlineAlert: (props: { message?: string }) => ReactRenderer.createElement("inline-alert", { "data-component": "inline-alert", message: props.message }) };
});
jest.mock("@core/ui/buttons", () => ({ ActionButton: (): null => null }));
jest.mock("@features/tickets/viewmodels/useTicketFormCatalog", () => ({
  useTicketFormCatalog: () => ({
    severities: [{ id: 3, code: "SV-03", label: "Medium" }],
    priorities: [{ value: "P2", label: "P2" }],
    ticketTypes: [{ value: "Incident", label: "Incident" }],
    supportTeams: [{ value: "1", label: "Team 1" }],
    teamMembers: new Array<never>(),
    severityConfigurationIssues: new Array<never>(),
    error: undefined as string | undefined,
    retry: jest.fn(),
  }),
}));
jest.mock("@features/tickets/components/TicketActionPanel/TicketStepperHeader", () => {
  const ReactRenderer = require("react");
  return { TicketStepperHeader: (props: { currentStep: number }) => ReactRenderer.createElement("ticket-stepper", { "data-component": "ticket-stepper", currentStep: props.currentStep }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketTriageStep", () => {
  const ReactRenderer = require("react");
  return {
    TicketTriageStep: (props: { onSubmitTriage(values: unknown): Promise<void> | void }) => ReactRenderer.createElement(
      "triage-step",
      {
        "data-component": "triage-step",
        onSubmit: () => props.onSubmitTriage({
          severityId: 3,
          severity: "Medium",
          technology: "",
          ticketType: "Incident",
          priority: "P2",
          categoryCode: "",
          selectedTeamCode: "1",
          routingOverrideReason: "",
          isOverrideSla: false,
          overrideSlaReason: "",
        }),
      },
    ),
  };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketAssignmentStep", () => {
  const ReactRenderer = require("react");
  return {
    TicketAssignmentStep: (props: { onSubmitAssignment(values: unknown): Promise<void> | void }) => ReactRenderer.createElement(
      "assignment-step",
      { "data-component": "assignment-step", onSubmit: () => props.onSubmitAssignment({ assignedTeamId: 1, primaryAssigneeId: "agent@ctin.vn", collaboratorIds: [] }) },
    ),
  };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketStatusChangeForm", () => {
  const ReactRenderer = require("react");
  return { TicketStatusChangeForm: (props: { onBack(): void }) => ReactRenderer.createElement("status-form", { "data-component": "status-form", onBack: props.onBack }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketActionMenu", () => {
  const ReactRenderer = require("react");
  return { TicketActionMenu: (props: unknown) => ReactRenderer.createElement("action-menu", { "data-component": "action-menu", ...(props as object) }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketResolveForm", () => ({ TicketResolveForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketCloseForm", () => ({ TicketCloseForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketReasonActionForm", () => ({ TicketReasonActionForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketWorklogForm", () => ({ TicketWorklogForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketMilestoneForm", () => ({ TicketMilestoneForm: (): null => null }));

import { TicketActionPanel } from "@features/tickets/components/TicketActionPanel/TicketActionPanel";
import type { ITicket } from "@features/tickets/models/ITicket";
import { toTicketUserMessage } from "@features/tickets/viewmodels/ticketUserMessage";

const ticket: ITicket = {
  id: 15,
  ticketNumber: "TSS-REP-QA-TKT-15",
  source: "Portal",
  status: "Triage" as ITicket["status"],
  summary: "QA Ticket 15",
  requesterEmail: "qa.user15@ctin.vn",
  supportProjectId: 1,
  severityId: 3,
  severity: "Medium",
  workflowCapabilities: { canAssign: true, canTriage: true },
};

describe("TicketActionPanel workflow feedback", () => {
  it("moves from Triage to Assignment after persistence completes", async () => {
    const onSubmitTriage: NonNullable<React.ComponentProps<typeof TicketActionPanel>["onSubmitTriage"]> = jest.fn(async () => undefined);
    const onSubmitAssignment: NonNullable<React.ComponentProps<typeof TicketActionPanel>["onSubmitAssignment"]> = jest.fn(async () => undefined);
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      initialAction: "triage",
      onClose: jest.fn(),
      onSubmitTriage,
      onSubmitAssignment,
    }));

    await act(async () => {
      await renderer.root.findByProps({ "data-component": "triage-step" }).props.onSubmit();
    });

    expect(onSubmitTriage).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByProps({ "data-component": "ticket-stepper" }).props.currentStep).toBe(2);
    expect(renderer.root.findAllByProps({ "data-component": "assignment-step" })).toHaveLength(1);
    renderer.unmount();
  });

  it("shows assignment success before closing the panel", async () => {
    const onClose = jest.fn();
    const onSubmitAssignment: NonNullable<React.ComponentProps<typeof TicketActionPanel>["onSubmitAssignment"]> = jest.fn(async () => undefined);
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      initialAction: "assign",
      onClose,
      onSubmitAssignment,
    }));
    await act(async () => undefined);

    await act(async () => {
      await renderer.root.findByProps({ "data-component": "assignment-step" }).props.onSubmit();
    });

    expect(renderer.root.findByProps({ "data-component": "inline-alert" }).props.message).toBe("Đã phân công chuyên viên xử lý thành công.");
    expect(onClose).not.toHaveBeenCalled();
    renderer.unmount();
  });

  it("closes a directly opened status form when the user goes back", () => {
    const onClose = jest.fn();
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: { ...ticket, workflowCapabilities: { ...ticket.workflowCapabilities, canWork: true } },
      initialAction: "status",
      onClose,
      onChangeStatus: jest.fn(),
    }));

    act(() => renderer.root.findByProps({ "data-component": "status-form" }).props.onBack());

    expect(onClose).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });

  it("shows assignment and hides status update for an incomplete Assigned Ticket", () => {
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: {
        ...ticket,
        status: "Assigned" as ITicket["status"],
        assignedTeamId: 1,
        assigneeEmail: undefined,
        workflowCapabilities: { canAssign: true, canWork: false, canCancel: true },
      },
      onClose: jest.fn(),
      onSubmitAssignment: jest.fn(),
      onChangeStatus: jest.fn(),
      onCancel: jest.fn(),
    }));

    const menu = renderer.root.findByProps({ "data-component": "action-menu" });
    expect(menu.props.canAssign).toBe(true);
    expect(menu.props.canChangeStatus).toBe(false);
    expect(menu.props.isAssigned).toBe(false);
    renderer.unmount();
  });

  it("explains the missing assignment prerequisite in Vietnamese", () => {
    expect(toTicketUserMessage(new Error("Assigned team and primary assignee are required before InProgress.")))
      .toBe("Cần phân công Nhóm hỗ trợ và Người xử lý chính trước khi chuyển phiếu sang Đang xử lý.");
  });
});
