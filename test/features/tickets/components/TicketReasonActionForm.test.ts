import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return { ConfirmDialog: (props: any) => props.open ? ReactRenderer.createElement("confirm-dialog", { ...props, "data-component": "confirm-dialog" }) : null };
});
jest.mock("@features/tickets/components/TicketActionPanel/TicketDynamicFormField", () => {
  const ReactRenderer = require("react");
  return {
    TicketDynamicFormField: (props: any) => ReactRenderer.createElement("dynamic-field", {
      ...props,
      "data-component": "dynamic-field",
    }),
  };
});

import { TicketReasonActionForm } from "@features/tickets/components/TicketActionPanel/TicketReasonActionForm";
import type { ITicketWorkflowFormGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import type { ITicket } from "@features/tickets/models/ITicket";

const ticket: ITicket = {
  id: 42,
  ticketNumber: "TSS-42",
  source: "Portal",
  status: "Resolved",
  summary: "Workflow form",
  requesterEmail: "requester@ctin.vn",
  severityCode: "SVRT-03",
  version: '"9"',
};

describe("TicketReasonActionForm dynamic FRM workflow", () => {
  it.each(["Close", "Approve", "Escalate"] as const)(
    "resolves, stores and forwards the %s response",
    async (action) => {
      const gateway: ITicketWorkflowFormGateway = {
        resolveForAction: jest.fn().mockResolvedValue({
          templateCode: `${action.toUpperCase()}-DEFAULT`,
          version: 1,
          name: `${action} form`,
          action,
          fields: [{
            fieldCode: "Evidence",
            label: "Evidence",
            type: "MultipleLines",
            required: true,
          }],
        }),
        validateAndStore: jest.fn().mockResolvedValue({
          response: {
            responseId: 700,
            ticketId: 42,
            templateCode: `${action.toUpperCase()}-DEFAULT`,
            version: 1,
            templateCodeVersion: `${action.toUpperCase()}-DEFAULT::1`,
            responseSummary: "Evidence: supplied",
          },
          findings: [],
        }),
        validate: jest.fn(),
      };
      const onSubmit = jest.fn().mockResolvedValue(undefined);
      let renderer: ReturnType<typeof create>;
      await act(async () => {
        renderer = create(React.createElement(TicketReasonActionForm, {
          ticket,
          title: action,
          submitLabel: action,
          placeholder: action,
          dynamicFormAction: action,
          closureFormGateway: gateway,
          onBack: jest.fn(),
          onSubmit,
          onSuccess: jest.fn(),
          onError: jest.fn(),
        }));
      });
      await act(async () => {
        renderer!.root.findByProps({ "data-component": "dynamic-field" }).props.onChange("supplied");
        renderer!.root.findByType("input").props.onChange({ target: { value: "Confirmed" } });
      });
      await act(async () => {
        renderer!.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props.onClick();
      });
      await act(async () => {
        await renderer!.root.findByProps({ "data-component": "confirm-dialog" }).props.onConfirm();
      });

      expect(gateway.resolveForAction).toHaveBeenCalledWith(expect.objectContaining({
        ticketId: 42,
        action,
        severityCode: "SVRT-03",
      }));
      expect(gateway.validateAndStore).toHaveBeenCalledWith(expect.objectContaining({
        ticketId: 42,
        answers: { Evidence: "supplied" },
      }));
      expect(onSubmit).toHaveBeenCalledWith(42, "Confirmed", '"9"', 700, undefined);
      renderer!.unmount();
    },
  );

  it("keeps the transition fail-closed and exposes a validation summary", async () => {
    const gateway: ITicketWorkflowFormGateway = {
      resolveForAction: jest.fn().mockResolvedValue({
        templateCode: "CLOSE-DEFAULT",
        version: 1,
        name: "Close form",
        action: "Close",
        fields: [{ fieldCode: "Evidence", label: "Evidence", type: "MultipleLines", required: true }],
      }),
      validateAndStore: jest.fn().mockResolvedValue({
        findings: [{ fieldCode: "Evidence", code: "REQUIRED", message: "Evidence is required." }],
      }),
      validate: jest.fn(),
    };
    const onSubmit = jest.fn();
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketReasonActionForm, {
        ticket,
        title: "Close",
        submitLabel: "Close",
        placeholder: "Close",
        dynamicFormAction: "Close",
        closureFormGateway: gateway,
        onBack: jest.fn(),
        onSubmit,
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }));
    });
    await act(async () => {
      renderer!.root.findByType("input").props.onChange({ target: { value: "Confirmed" } });
      renderer!.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props.onClick();
    });
    await act(async () => {
      await renderer!.root.findByProps({ "data-component": "confirm-dialog" }).props.onConfirm();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("Evidence is required.");
    renderer!.unmount();
  });

  it("reuses the stored response when the Ticket transition is retried", async () => {
    const gateway: ITicketWorkflowFormGateway = {
      resolveForAction: jest.fn().mockResolvedValue({
        templateCode: "ESCALATE-DEFAULT",
        version: 1,
        name: "Escalate form",
        action: "Escalate",
        fields: [],
      }),
      validateAndStore: jest.fn().mockResolvedValue({
        response: {
          responseId: 701,
          ticketId: 42,
          templateCode: "ESCALATE-DEFAULT",
          version: 1,
          templateCodeVersion: "ESCALATE-DEFAULT::1",
          responseSummary: "",
        },
        findings: [],
      }),
      validate: jest.fn(),
    };
    const onSubmit = jest.fn()
      .mockRejectedValueOnce(new Error("Ticket write failed"))
      .mockResolvedValueOnce(undefined);
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketReasonActionForm, {
        ticket,
        title: "Escalate",
        submitLabel: "Escalate",
        placeholder: "Escalate",
        dynamicFormAction: "Escalate",
        closureFormGateway: gateway,
        onBack: jest.fn(),
        onSubmit,
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }));
    });
    await act(async () => {
      renderer!.root.findByType("input").props.onChange({ target: { value: "Confirmed" } });
      renderer!.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props.onClick();
    });
    const confirm = (): Promise<void> => renderer!.root
      .findByProps({ "data-component": "confirm-dialog" }).props.onConfirm();
    await act(async () => { await confirm(); });
    await act(async () => { await confirm(); });

    expect(gateway.validateAndStore).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith(42, "Confirmed", '"9"', 701, undefined);
    renderer!.unmount();
  });

  it("keeps compatible answers and offers reload when the business release is stale", async () => {
    const resolveForAction = jest.fn()
      .mockResolvedValueOnce({
        templateCode: "CLOSE-DEFAULT",
        version: 1,
        name: "Close form v1",
        action: "Close",
        fields: [{ fieldCode: "Evidence", label: "Evidence", type: "MultipleLines", required: true }],
      })
      .mockResolvedValueOnce({
        templateCode: "CLOSE-DEFAULT",
        version: 2,
        name: "Close form v2",
        action: "Close",
        fields: [{ fieldCode: "Evidence", label: "Evidence", type: "MultipleLines", required: true }],
      });
    const gateway: ITicketWorkflowFormGateway = {
      resolveForAction,
      validateAndStore: jest.fn().mockResolvedValue({
        findings: [{ code: "TEMPLATE_NOT_PUBLISHED", message: "Bản phát hành đã cũ." }],
      }),
      validate: jest.fn(),
    };
    const onSubmit = jest.fn();
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketReasonActionForm, {
        ticket,
        title: "Close",
        submitLabel: "Close",
        placeholder: "Close",
        dynamicFormAction: "Close",
        closureFormGateway: gateway,
        onBack: jest.fn(),
        onSubmit,
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }));
    });
    await act(async () => {
      renderer!.root.findByProps({ "data-component": "dynamic-field" }).props.onChange("Giữ câu trả lời này");
      renderer!.root.findByType("input").props.onChange({ target: { value: "Confirmed" } });
      renderer!.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props.onClick();
    });
    await act(async () => {
      await renderer!.root.findByProps({ "data-component": "confirm-dialog" }).props.onConfirm();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer!.toJSON())).toContain("tải lại biểu mẫu");
    await act(async () => {
      renderer!.root.findAllByType("button").find((button) => button.props.iconName === "Sync")?.props.onClick();
    });
    expect(resolveForAction).toHaveBeenCalledTimes(2);
    expect(renderer!.root.findByProps({ "data-component": "dynamic-field" }).props.value)
      .toBe("Giữ câu trả lời này");
    renderer!.unmount();
  });
});
