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
    customers: [],
    severities: [{ id: 3, code: "SV-03", label: "Medium" }],
    priorities: [{ value: "P2", label: "P2" }],
    ticketTypes: [{ value: "Incident", label: "Incident" }],
    technologies: [{ key: "REACTJS", label: "REACTJS" }],
    supportTeams: [{ value: "1", label: "Team 1" }],
    teamMembers: new Array<never>(),
    severityConfigurationIssues: new Array<never>(),
    error: undefined as string | undefined,
    retry: jest.fn(),
  }),
}));
jest.mock("@features/tickets/components/TicketActionPanel/TicketStepperHeader", () => {
  const ReactRenderer = require("react");
  return { TicketStepperHeader: (props: { currentStep: number; canNavigateToStep1?: boolean }) => ReactRenderer.createElement("ticket-stepper", { "data-component": "ticket-stepper", currentStep: props.currentStep, canNavigateToStep1: props.canNavigateToStep1 }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketTriageStep", () => {
  const ReactRenderer = require("react");
  return {
    TicketTriageStep: (props: { routingAdapter?: unknown; ticketTypes?: readonly { key: string; label: string }[]; onSubmitTriage(values: unknown): Promise<void> | void; onTriageSaved?(routing: { severity?: string; slaKey?: string }): void; onContinueToAssign(): void }) => ReactRenderer.createElement(
      "triage-step",
      {
        "data-component": "triage-step",
        hasRoutingAdapter: Boolean(props.routingAdapter),
        ticketTypes: props.ticketTypes,
        onSubmit: async () => {
          await props.onSubmitTriage({
          severityId: 3,
          severity: "Medium",
          technologyKey: "REACTJS",
          routingScopeType: "Technology",
          routingScopeValue: "REACTJS",
          ticketType: "Incident",
          priority: "P2",
          categoryCode: "",
          isOverrideSla: false,
          overrideSlaReason: "",
          });
          props.onTriageSaved?.({ severity: "SV-03", slaKey: "SLA-NEW" });
        },
        onContinue: props.onContinueToAssign,
      },
    ),
  };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketAssignmentStep", () => {
  const ReactRenderer = require("react");
  return {
    TicketAssignmentStep: (props: { routingContext: unknown; canBackToTriage?: boolean; onInitialLoadComplete?(): void; onSubmitAssignment(values: unknown): Promise<void> | void }) => {
      ReactRenderer.useEffect(() => { props.onInitialLoadComplete?.(); }, [props.onInitialLoadComplete]);
      return ReactRenderer.createElement(
      "assignment-step",
      { "data-component": "assignment-step", routingContext: props.routingContext, canBackToTriage: props.canBackToTriage, onSubmit: () => props.onSubmitAssignment({ assignedTeamId: 1, primaryAssigneeId: "agent@ctin.vn", collaboratorIds: [] }) },
      );
    },
  };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketStatusChangeForm", () => {
  const ReactRenderer = require("react");
  return { TicketStatusChangeForm: (props: { onBack(): void }) => ReactRenderer.createElement("status-form", { ...props, "data-component": "status-form" }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketActionMenu", () => {
  const ReactRenderer = require("react");
  return { TicketActionMenu: (props: unknown) => ReactRenderer.createElement("action-menu", { "data-component": "action-menu", ...(props as object) }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketResolveForm", () => ({ TicketResolveForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketCloseForm", () => ({ TicketCloseForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketReasonActionForm", () => {
  const ReactRenderer = require("react");
  return { TicketReasonActionForm: (props: unknown) => ReactRenderer.createElement("reason-form", { "data-component": "reason-form", ...(props as object) }) };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketWorklogForm", () => ({ TicketWorklogForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketMilestoneForm", () => ({ TicketMilestoneForm: (): null => null }));
jest.mock("@features/tickets/components/TicketActionPanel/TicketMetadataEditForm", () => {
  const ReactRenderer = require("react");
  return { TicketMetadataEditForm: (props: unknown) => ReactRenderer.createElement("metadata-edit-form", { "data-component": "metadata-edit-form", ...(props as object) }) };
});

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
  it.each([
    ["reopen", "Closed", "canReopen"],
    ["cancel", "InProgress", "canCancel"],
    ["close", "Resolved", "canClose"],
  ] as const)("submits %s from its form without another confirmation", async (action, status, capability) => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketActionPanel, {
        isOpen: true,
        ticket: { ...ticket, status, workflowCapabilities: { [capability]: true } },
        initialAction: action,
        onClose: jest.fn(),
        onReopen: jest.fn(),
        onCancel: jest.fn(),
        onCloseTicket: jest.fn(),
      }));
    });
    expect(renderer.root.findByProps({ "data-component": "reason-form" }).props.requireConfirmation).toBe(false);
    act(() => renderer.unmount());
  });

  it("does not offer a return to classification when an in-progress ticket cannot be triaged", async () => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketActionPanel, {
        isOpen: true,
        ticket: { ...ticket, status: "InProgress", workflowCapabilities: { canAssign: true, canTriage: false } },
        initialAction: "assign",
        onClose: jest.fn(),
        onSubmitAssignment: jest.fn(),
      }));
    });
    expect(renderer.root.findByProps({ "data-component": "assignment-step" }).props.canBackToTriage).toBe(false);
    expect(renderer.root.findAllByProps({ "data-component": "ticket-stepper" })).toHaveLength(0);
    act(() => renderer.unmount());
  });

  it("reveals an immediately ready assignment without getting stuck on initial loading", async () => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketActionPanel, {
        isOpen: true, ticket, initialAction: "assign", onClose: jest.fn(), onSubmitAssignment: jest.fn(),
      }));
    });
    expect(renderer.root.findAllByProps({ role: "status" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ hidden: true })).toHaveLength(0);
    act(() => renderer.unmount());
  });

  it("locks action controls while the latest ticket context is loading", () => {
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: { ...ticket, status: "Closed", workflowCapabilities: { canReopen: true } },
      initialAction: "reopen",
      isActionContextLoading: true,
      onClose: jest.fn(),
      onReopen: jest.fn(),
    }));

    expect(renderer.root.findByType("fieldset").props.disabled).toBe(true);
    expect(renderer.root.findByProps({ role: "status" }).props["aria-live"]).toBe("polite");
    expect(renderer.root.findAllByProps({ "data-component": "inline-alert" })).toHaveLength(0);
    act(() => renderer.unmount());
  });

  it("shows catalog ticket types before a new Ticket has classification", () => {
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: {
        ...ticket,
        severityId: undefined,
        severity: undefined,
        ticketType: undefined,
      },
      initialAction: "triage",
      onClose: jest.fn(),
      onSubmitTriage: jest.fn(),
    }));

    expect(renderer.root.findByProps({ "data-component": "triage-step" }).props.ticketTypes)
      .toEqual([{ key: "Incident", label: "Incident" }]);
    renderer.unmount();
  });

  it.each([320, 375, 768, 769, 1024, 1025, 1440])("keeps routing scopes connected at the %ipx layout checkpoint", (width) => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      initialAction: "triage",
      routingAdapter: {} as never,
      onClose: jest.fn(),
      onSubmitTriage: jest.fn(),
    }));

    expect(renderer.root.findByProps({ "data-component": "triage-step" }).props.hasRoutingAdapter).toBe(true);
    renderer.unmount();
  });

  it("waits for an explicit continue action after Triage persistence completes", async () => {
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
    expect(renderer.root.findByProps({ "data-component": "ticket-stepper" }).props.currentStep).toBe(1);
    expect(renderer.root.findAllByProps({ "data-component": "assignment-step" })).toHaveLength(0);
    act(() => renderer.root.findByProps({ "data-component": "triage-step" }).props.onContinue());
    expect(renderer.root.findAllByProps({ "data-component": "ticket-stepper" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-component": "assignment-step" })).toHaveLength(1);
    expect(renderer.root.findByProps({ "data-component": "assignment-step" }).props.routingContext)
      .toEqual(expect.objectContaining({ severity: "SV-03", slaKey: "SLA-NEW" }));
    renderer.unmount();
  });

  it("shows assignment success before closing the panel", async () => {
    const onClose = jest.fn();
    const onSubmitAssignment: NonNullable<React.ComponentProps<typeof TicketActionPanel>["onSubmitAssignment"]> = jest.fn(async () => undefined);
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketActionPanel, {
        isOpen: true,
        ticket,
        initialAction: "assign",
        onClose,
        onSubmitAssignment,
      }));
    });

    await act(async () => {
      await renderer.root.findByProps({ "data-component": "assignment-step" }).props.onSubmit();
    });

    expect(renderer.root.findByProps({ "data-component": "inline-alert" }).props.message).toBe("Đã phân công và bắt đầu xử lý phiếu thành công.");
    expect(onClose).not.toHaveBeenCalled();
    act(() => renderer.unmount());
  });

  it("shows a post-commit assignment warning returned by the command", async () => {
    const warning = "Ticket đã được phân công nhưng chưa gửi được thông báo.";
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      initialAction: "assign",
      onClose: jest.fn(),
      onSubmitAssignment: jest.fn(async () => ({ warning })),
    }));
    await act(async () => undefined);

    await act(async () => {
      await renderer.root.findByProps({ "data-component": "assignment-step" }).props.onSubmit();
    });

    const alerts = renderer.root.findAllByProps({ "data-component": "inline-alert" });
    expect(alerts.some((alert) => alert.props.message === warning)).toBe(true);
    renderer.unmount();
  });

  it("closes a directly opened status form when the user goes back", () => {
    const onClose = jest.fn();
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: { ...ticket, status: "InProgress" as ITicket["status"], workflowCapabilities: { canWait: true } },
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
    expect(menu.props.statusAction).toBeUndefined();
    expect(menu.props.isAssigned).toBe(false);
    renderer.unmount();
  });

  it("starts an assigned Ticket directly without opening the status form", async () => {
    const onChangeStatus = jest.fn().mockResolvedValue(undefined);
    const assignedTicket: ITicket = {
      ...ticket,
      status: "Assigned" as ITicket["status"],
      assignedTeamId: 1,
      assigneeEmail: "agent@ctin.vn",
      version: '\"5\"',
      workflowCapabilities: { canWork: true },
    };
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: assignedTicket,
      onClose: jest.fn(),
      onChangeStatus,
    }));

    const menu = renderer.root.findByProps({ "data-component": "action-menu" });
    expect(menu.props.statusAction).toBe("start");
    await act(async () => {
      await menu.props.onRunStatusAction("start");
    });

    expect(onChangeStatus).toHaveBeenCalledWith(assignedTicket.id, "InProgress", undefined, undefined, '\"5\"');
    expect(renderer.root.findAllByProps({ "data-component": "status-form" })).toHaveLength(0);
    renderer.unmount();
  });

  it("resumes a waiting Ticket directly and opens the form only when moving to Waiting", async () => {
    const onChangeStatus = jest.fn().mockResolvedValue(undefined);
    const waitingTicket: ITicket = {
      ...ticket,
      status: "Waiting" as ITicket["status"],
      assignedTeamId: 1,
      assigneeEmail: "agent@ctin.vn",
      workflowCapabilities: { canWork: true },
    };
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: waitingTicket,
      onClose: jest.fn(),
      onChangeStatus,
    }));

    const menu = renderer.root.findByProps({ "data-component": "action-menu" });
    expect(menu.props.statusAction).toBe("resume");
    await act(async () => {
      await menu.props.onRunStatusAction("resume");
    });
    expect(onChangeStatus).toHaveBeenCalledWith(waitingTicket.id, "InProgress", undefined, undefined, waitingTicket.version);

    renderer.update(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: { ...waitingTicket, status: "InProgress" as ITicket["status"], workflowCapabilities: { canWait: true } },
      onClose: jest.fn(),
      onChangeStatus,
    }));
    const inProgressMenu = renderer.root.findByProps({ "data-component": "action-menu" });
    expect(inProgressMenu.props.statusAction).toBe("wait");
    act(() => inProgressMenu.props.onRunStatusAction("wait"));
    expect(renderer.root.findAllByProps({ "data-component": "status-form" })).toHaveLength(1);
    renderer.unmount();
  });

  it("explains the missing assignment prerequisite in Vietnamese", () => {
    expect(toTicketUserMessage(new Error("Assigned team and primary assignee are required before InProgress.")))
      .toBe("Cần phân công Nhóm hỗ trợ và Người xử lý chính trước khi chuyển phiếu sang Đang xử lý.");
  });

  it("omits duplicate ticket number in summary during triage and assign wizard while keeping it for other actions", () => {
    // 1. In triage wizard mode (initialAction = "triage")
    const triageRenderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      initialAction: "triage",
      onClose: jest.fn(),
    }));
    const triageHeaders = triageRenderer.root.findAllByType("h3");
    expect(triageHeaders.length).toBe(0);
    triageRenderer.unmount();

    // 2. In assign wizard mode (initialAction = "assign")
    const assignRenderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      initialAction: "assign",
      onClose: jest.fn(),
    }));
    const assignHeaders = assignRenderer.root.findAllByType("h3");
    expect(assignHeaders.length).toBe(0);
    assignRenderer.unmount();

    // 3. In default / menu mode
    const menuRenderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket,
      onClose: jest.fn(),
    }));
    const menuHeaders = menuRenderer.root.findAllByType("h3");
    expect(menuHeaders.length).toBe(1);
    expect(menuHeaders[0].children).toContain(ticket.ticketNumber);
    menuRenderer.unmount();
  });

  it("renders status as a pill badge with icon in the summary card", () => {
    const triagedTicket: ITicket = { ...ticket, status: "Triage" as any };
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: triagedTicket,
      initialAction: "triage",
      onClose: jest.fn(),
    }));
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain("Đã phân loại");
    expect(json).toContain("CircleFill");
    renderer.unmount();
  });

  it("opens metadata edit form directly for an Assigned ticket when initialAction is editMetadata", () => {
    const assignedTicket: ITicket = {
      ...ticket,
      status: "Assigned" as any,
      assigneeEmail: "agent@ctin.vn",
      assignedTeamId: 2,
    };
    const renderer = create(React.createElement(TicketActionPanel, {
      isOpen: true,
      ticket: assignedTicket,
      initialAction: "editMetadata",
      onClose: jest.fn(),
      onUpdateMetadata: jest.fn(),
    }));
    expect(renderer.root.findAllByProps({ "data-component": "metadata-edit-form" })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ "data-component": "action-menu" })).toHaveLength(0);
    renderer.unmount();
  });
});
