import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    ConfirmDialog: (props: any) => props.open ? ReactRenderer.createElement("confirm-dialog", { ...props, "data-component": "confirm-dialog" }) : null,
    DropdownField: (props: any) => ReactRenderer.createElement("dropdown-field", { "data-component": "dropdown-field", ...(props as object) }),
  };
});

jest.mock("@core/ui/fields/CustomTextField", () => {
  const ReactRenderer = require("react");
  return {
    __esModule: true,
    default: (props: any) => ReactRenderer.createElement("custom-text-field", props),
  };
});

jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return {
    InlineAlert: (props: any) => ReactRenderer.createElement("inline-alert", { "data-component": "inline-alert", ...(props as object) }),
  };
});

jest.mock("@features/tickets/components/TicketForm/PriorityComboBoxField", () => {
  const ReactRenderer = require("react");
  return {
    PriorityComboBoxField: (props: any) => ReactRenderer.createElement("priority-field", props),
  };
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

import { TicketCloseForm } from "@features/tickets/components/TicketActionPanel/TicketCloseForm";
import { TicketResolveForm } from "@features/tickets/components/TicketActionPanel/TicketResolveForm";
import { TicketTimeline } from "@features/tickets/components/TicketTimeline/TicketTimeline";
import { TicketReasonActionForm } from "@features/tickets/components/TicketActionPanel/TicketReasonActionForm";
import { TicketScopeCorrectionForm } from "@features/tickets/components/TicketActionPanel/TicketScopeCorrectionForm";
import { TicketTechnicalClassificationForm } from "@features/tickets/components/TicketActionPanel/TicketTechnicalClassificationForm";
import { TicketWorklogForm } from "@features/tickets/components/TicketActionPanel/TicketWorklogForm";
import type { ITicket } from "@features/tickets/models/ITicket";
import type { ITicketWorkflowFormGateway } from "@features/tickets/contracts/ITicketDependencyGateways";

describe("Tickets - Action Forms Suite", () => {
  describe("TicketCloseForm", () => {
    const ticket: ITicket = {
      id: 22,
      ticketNumber: "TSS-REP-QA-TKT-22",
      source: "Portal",
      status: "Resolved",
      summary: "QA Ticket 22",
      requesterEmail: "qa.user22@ctin.vn",
      closureFormResponseId: 70,
      version: '"8"',
    };

    it("passes the current SharePoint ETag when closing", async () => {
      const onCloseTicket = jest.fn().mockResolvedValue(undefined);
      const renderer = create(React.createElement(TicketCloseForm, {
        ticket,
        onBack: jest.fn(),
        onCloseTicket,
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }));

      await act(async () => {
        renderer.root.findByType("input").props.onChange({ target: { value: "Đã xác nhận nghiệm thu" } });
      });
      await act(async () => {
        renderer.root.findAllByType("button").find((button) => button.props.iconName === "Lock")?.props.onClick();
      });

      expect(onCloseTicket).toHaveBeenCalledWith(22, "Đã xác nhận nghiệm thu", '"8"');
      expect(renderer.root.findAllByProps({ "data-component": "confirm-dialog" })).toHaveLength(0);
      renderer.unmount();
    });
  });

  describe("TicketResolveForm", () => {
    const ticket: ITicket = {
      id: 783,
      ticketNumber: "TSS-REP-QA-TKT-19",
      source: "Portal",
      status: "InProgress",
      region: "North",
      summary: "QA Ticket 19",
      requesterEmail: "qa.user19@ctin.vn",
      version: '"5"',
    };

    it("passes the current SharePoint ETag when resolving", async () => {
      const onResolve = jest.fn().mockResolvedValue(undefined);
      const closureFormGateway = {
        resolveForAction: jest.fn().mockResolvedValue({
          templateCode: "RESOLVE-DEFAULT",
          version: 1,
          name: "Biểu mẫu hoàn tất",
          action: "Resolve" as const,
          fields: [],
        }),
        validateAndStore: jest.fn().mockResolvedValue({
          response: {
            responseId: 91,
            ticketId: ticket.id,
            templateCode: "RESOLVE-DEFAULT",
            version: 1,
            templateCodeVersion: "RESOLVE-DEFAULT::1",
            responseSummary: "",
          },
          findings: [],
        }),
        validate: jest.fn().mockResolvedValue({ valid: true }),
      };
      let renderer: ReactTestRenderer;
      await act(async () => {
        renderer = create(React.createElement(TicketResolveForm, {
          ticket,
          onBack: jest.fn(),
          onResolve,
          closureFormGateway,
          onSuccess: jest.fn(),
          onError: jest.fn(),
        }));
      });

      const inputs = renderer!.root.findAllByType("textarea");
      await act(async () => {
        inputs[0].props.onChange({ target: { value: "Lỗi cấu hình" } });
      });
      await act(async () => {
        inputs[1].props.onChange({ target: { value: "Khởi động lại" } });
      });
      await act(async () => {
        inputs[2].props.onChange({ target: { value: "Đã khắc phục" } });
      });

      const submit = renderer!.root.findAllByType("button").find((button) => button.props.iconName === "CheckMark");
      await act(async () => {
        await submit?.props.onClick();
      });

      expect(closureFormGateway.validateAndStore).toHaveBeenCalledWith({
        ticketId: 783,
        action: "Resolve",
        customerKey: undefined,
        projectKey: undefined,
        ticketTypeKey: undefined,
        severityCode: undefined,
        statusKey: "InProgress",
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: {},
      });
      expect(onResolve).toHaveBeenCalledWith(783, {
        rootCause: "Lỗi cấu hình",
        workaround: "Khởi động lại",
        resolution: "Đã khắc phục",
      }, '"5"', 91);
      renderer!.unmount();
    });

    it("keeps root cause and workaround optional when resolving", async () => {
      const onResolve = jest.fn().mockResolvedValue(undefined);
      const closureFormGateway = {
        resolveForAction: jest.fn().mockResolvedValue({
          templateCode: "RESOLVE-DEFAULT",
          version: 1,
          name: "Biểu mẫu hoàn tất",
          action: "Resolve" as const,
          fields: [
            { fieldCode: "RootCause", label: "Nguyên nhân gốc", type: "MultipleLines" as const, required: true },
            { fieldCode: "Workaround", label: "Giải pháp tạm thời", type: "MultipleLines" as const, required: true },
            { fieldCode: "Resolution", label: "Giải pháp cuối cùng", type: "MultipleLines" as const, required: true },
          ],
        }),
        validateAndStore: jest.fn().mockResolvedValue({
          response: {
            responseId: 92,
            ticketId: ticket.id,
            templateCode: "RESOLVE-DEFAULT",
            version: 1,
            templateCodeVersion: "RESOLVE-DEFAULT::1",
            responseSummary: "",
          },
          findings: [],
        }),
        validate: jest.fn().mockResolvedValue({ valid: true }),
      };
      let renderer: ReactTestRenderer;
      await act(async () => {
        renderer = create(React.createElement(TicketResolveForm, {
          ticket,
          onBack: jest.fn(),
          onResolve,
          closureFormGateway,
          onSuccess: jest.fn(),
          onError: jest.fn(),
        }));
      });

      const rootCauseLabel = renderer!.root.findAllByType("label").find((label) => label.props.htmlFor === "ticket-root-cause");
      const workaroundLabel = renderer!.root.findAllByType("label").find((label) => label.props.htmlFor === "ticket-workaround");
      expect(rootCauseLabel?.findAllByType("b")).toHaveLength(0);
      expect(workaroundLabel?.findAllByType("b")).toHaveLength(0);
      expect(renderer!.root.findAllByType("label").find((label) => label.props.htmlFor === "ticket-resolution")?.findAllByType("b")).toHaveLength(1);

      await act(async () => {
        renderer!.root.findByProps({ id: "ticket-resolution" }).props.onChange({ target: { value: "Đã khắc phục" } });
      });
      const submit = renderer!.root.findAllByType("button").find((button) => button.props.iconName === "CheckMark");
      await act(async () => {
        await submit?.props.onClick();
      });

      expect(onResolve).toHaveBeenCalledWith(783, {
        rootCause: undefined,
        workaround: undefined,
        resolution: "Đã khắc phục",
      }, '"5"', 92);
      renderer!.unmount();
    });
  });

  describe("TicketTimeline", () => {
    it("labels the initial SharePoint status activity as initialized", () => {
      const renderer = create(React.createElement(TicketTimeline, {
        events: [{
          ticketId: 71,
          type: "StatusChanged",
          actor: { email: "creator@ctin.vn", displayName: "Người tạo" },
          occurredAt: new Date("2026-08-11T07:00:00.000Z"),
          changes: { content: "Created by creator@ctin.vn" },
        }],
      }));

      const output = JSON.stringify(renderer.toJSON());
      expect(output).toContain("Đã khởi tạo");
      expect(output).toContain("Đã tạo bởi creator@ctin.vn");
      expect(output).not.toContain("Đã đổi trạng thái");
      renderer.unmount();
    });

    it("renders Vietnamese activity labels and readable details", () => {
      const renderer = create(React.createElement(TicketTimeline, {
        events: [{
          ticketId: 71,
          type: "StatusChanged",
          actor: { email: "engineer@ctin.vn", displayName: "Kỹ sư hỗ trợ" },
          occurredAt: new Date("2026-08-11T08:00:00.000Z"),
          changes: { content: "Status by engineer@ctin.vn", durationMinutes: 30 },
        }],
      }));

      const output = JSON.stringify(renderer.toJSON());
      expect(output).toContain("LỊCH SỬ HOẠT ĐỘNG");
      expect(output).toContain("Đã đổi trạng thái");
      expect(output).toContain("Nội dung: Đã đổi trạng thái bởi engineer@ctin.vn");
      expect(output).toContain("Thời lượng (phút): 30");
      renderer.unmount();
    });

    it("describes a pending assignment as participant synchronization, not attachment upload", () => {
      const renderer = create(React.createElement(TicketTimeline, {
        events: [{
          ticketId: 71,
          type: "Assigned",
          activityType: "Assign",
          actor: { email: "lead@ctin.vn", displayName: "Trưởng nhóm" },
          occurredAt: new Date("2026-08-11T08:00:00.000Z"),
          persistenceState: "Pending",
          changes: { content: "Assign by lead@ctin.vn" },
        }],
      }));

      const output = JSON.stringify(renderer.toJSON());
      expect(output).toContain("Phân công đang chờ đồng bộ người tham gia.");
      expect(output).not.toContain("Attachment đang chờ hoàn tất.");
      renderer.unmount();
    });

    it("keeps the attachment message only for a pending Worklog", () => {
      const renderer = create(React.createElement(TicketTimeline, {
        events: [{
          ticketId: 71,
          type: "StatusChanged",
          activityType: "Worklog",
          actor: { email: "engineer@ctin.vn", displayName: "Kỹ sư hỗ trợ" },
          occurredAt: new Date("2026-08-11T08:00:00.000Z"),
          persistenceState: "Pending",
          changes: { content: "Đang tải bằng chứng" },
        }],
      }));

      expect(JSON.stringify(renderer.toJSON())).toContain("Attachment đang chờ hoàn tất.");
      renderer.unmount();
    });

    it("keeps internal RMA activity links in the current tab and external links in a new tab", () => {
      const renderer = create(React.createElement(TicketTimeline, {
        events: [{
          ticketId: 71,
          type: "StatusChanged",
          actor: { email: "engineer@ctin.vn", displayName: "Kỹ sư hỗ trợ" },
          occurredAt: new Date("2026-08-11T08:00:00.000Z"),
          changes: {},
          links: [
            { label: "RMA nội bộ", url: "#/assets?section=rma&rmaId=31" },
            { label: "RMA absolute", url: "https://test.local/sites/tss#/assets?rmaId=32&section=RMA" },
            { label: "RMA encoded", url: "https://test.local/sites/tss%23%2Fassets%3FrmaId%3D33%26section%3Drma" },
            { label: "Tài liệu ngoài", url: "https://example.test/file" },
          ],
        }],
      }));
      const links = renderer.root.findAllByType("a");

      expect(links.find((link) => link.props.href === "#/assets?section=rma&rmaId=31")?.props.target).toBeUndefined();
      expect(links.find((link) => link.props.href.indexOf("rmaId=32") >= 0)?.props.target).toBeUndefined();
      expect(links.find((link) => link.props.href.indexOf("rmaId%3D33") >= 0)?.props.target).toBeUndefined();
      expect(links.find((link) => link.props.href === "https://example.test/file")?.props.target).toBe("_blank");
      expect(links.find((link) => link.props.href === "#/assets?section=rma&rmaId=31")?.props.className).toBe("activityLink");
      renderer.unmount();
    });

    it("maps an internal RMA link to the activity content and removes the duplicate link row", () => {
      const content = "[RMA] RMA-20260903-OPENE20E - VendorRejected - VendorRejected";
      const displayedContent = "[RMA] RMA-20260903-OPENE20E - VendorRejected";
      const renderer = create(React.createElement(TicketTimeline, {
        events: [{
          ticketId: 71,
          type: "StatusChanged",
          activityType: "Worklog",
          actor: { email: "engineer@ctin.vn", displayName: "Kỹ sư hỗ trợ" },
          occurredAt: new Date("2026-08-11T08:00:00.000Z"),
          changes: { content },
          links: [{
            label: "RMA-20260903-OPENE20E",
            url: "https://test.local/sites/tss#/assets?section=rma&rmaId=31",
          }],
        }],
      }));
      const rmaLink = renderer.root.findAllByType("a").find((link) => link.props.href.indexOf("rmaId=31") >= 0);

      expect(rmaLink).toBeDefined();
      expect(rmaLink?.children.join("")).toBe(displayedContent);
      expect(rmaLink?.props.className).toBe("activityContentLink");
      expect(rmaLink?.props.target).toBeUndefined();
      expect(renderer.root.findAllByProps({ "aria-label": "Liên kết của hoạt động" })).toHaveLength(0);
      renderer.unmount();
    });

    it("renders fields and answers from the linked immutable snapshot", () => {
      const renderer = create(React.createElement(TicketTimeline, {
        events: [],
        formResponseId: 700,
        formResponse: {
          responseId: 700,
          ticketId: 71,
          templateCode: "CLOSE-DEFAULT",
          version: 1,
          templateCodeVersion: "CLOSE-DEFAULT_1",
          responseSummary: "Bằng chứng: Snapshot cũ",
          fields: [{ fieldCode: "Evidence", label: "Bằng chứng", type: "MultipleLines", required: true }],
          answers: { Evidence: "Snapshot cũ" },
        },
      }));

      const output = JSON.stringify(renderer.toJSON());
      expect(output).toContain("CLOSE-DEFAULT");
      expect(output).toContain("bản phát hành");
      expect(output).toContain("Bằng chứng");
      expect(output).toContain("Snapshot cũ");
      renderer.unmount();
    });

    it("only exposes Worklog correction when the capability is granted", () => {
      const event = {
        ticketId: 71,
        id: 17,
        type: "StatusChanged" as const,
        activityType: "Worklog",
        actor: { email: "engineer@ctin.vn", displayName: "Engineer" },
        occurredAt: new Date("2026-08-11T08:00:00.000Z"),
        changes: { content: "Collected logs", durationMinutes: 30 },
      };
      const denied = create(React.createElement(TicketTimeline, { events: [event], canCorrectWorklog: false, onCorrectWorklog: jest.fn() }));
      expect(JSON.stringify(denied.toJSON())).not.toContain("Correction");
      denied.unmount();

      const allowed = create(React.createElement(TicketTimeline, { events: [event], canCorrectWorklog: true, onCorrectWorklog: jest.fn() }));
      expect(JSON.stringify(allowed.toJSON())).toContain("Correction");
      allowed.unmount();
    });
  });

  describe("TicketReasonActionForm", () => {
    const actionTicket: ITicket = {
      id: 42,
      ticketNumber: "TSS-42",
      source: "Portal",
      status: "Resolved",
      summary: "Workflow form",
      requesterEmail: "requester@ctin.vn",
      severityCode: "SVRT-03",
      version: '"9"',
    };

    it.each([
      ["Mở lại phiếu", 375, true],
      ["Hủy phiếu", 900, true],
      ["Đóng phiếu yêu cầu", 1280, false],
    ])("submits %s immediately with visible loading feedback at %ipx", async (submitLabel, viewportWidth, reasonRequired) => {
      const originalWidth = window.innerWidth;
      Object.defineProperty(window, "innerWidth", { configurable: true, value: viewportWidth });
      let finishSubmit: () => void = () => undefined;
      const onSubmit = jest.fn(() => new Promise<void>((resolve) => { finishSubmit = resolve; }));
      const onSuccess = jest.fn();
      const renderer = create(React.createElement(TicketReasonActionForm, {
        ticket: actionTicket,
        title: submitLabel,
        submitLabel,
        placeholder: "Lý do",
        reasonRequired,
        requireConfirmation: false,
        onBack: jest.fn(),
        onSubmit,
        onSuccess,
        onError: jest.fn(),
      }));
      act(() => renderer.root.findByType("input").props.onChange({ target: { value: "Đã kiểm tra" } }));
      const submitButton = renderer.root.findAllByType("button").find((button) => button.props.iconName === "Completed");
      act(() => {
        submitButton?.props.onClick();
        submitButton?.props.onClick();
      });
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(renderer.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props)
        .toEqual(expect.objectContaining({ loading: true, disabled: true, label: "Đang xử lý..." }));
      expect(renderer.root.findAllByProps({ "data-component": "confirm-dialog" })).toHaveLength(0);
      expect(onSuccess).not.toHaveBeenCalled();
      await act(async () => { finishSubmit(); await Promise.resolve(); });
      expect(onSuccess).toHaveBeenCalledTimes(1);
      act(() => renderer.unmount());
      Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    });

    it("restores the submit button after a failed direct action", async () => {
      const onError = jest.fn();
      const renderer = create(React.createElement(TicketReasonActionForm, {
        ticket: actionTicket,
        title: "Mở lại Ticket",
        submitLabel: "Mở lại phiếu",
        placeholder: "Lý do",
        requireConfirmation: false,
        onBack: jest.fn(),
        onSubmit: jest.fn().mockRejectedValue(new Error("Lưu thất bại")),
        onSuccess: jest.fn(),
        onError,
      }));
      act(() => renderer.root.findByType("input").props.onChange({ target: { value: "Nhập nhầm" } }));
      await act(async () => {
        renderer.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props.onClick();
        await Promise.resolve();
      });
      expect(onError).toHaveBeenCalledTimes(1);
      expect(renderer.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props)
        .toEqual(expect.objectContaining({ loading: false, disabled: false, label: "Mở lại phiếu" }));
      act(() => renderer.unmount());
    });

    it("fills closure content when the latest Ticket data arrives", async () => {
      const props = {
        ticket: actionTicket,
        title: "Đóng phiếu yêu cầu",
        submitLabel: "Đóng phiếu yêu cầu",
        placeholder: "Ghi chú",
        reasonRequired: false,
        requireConfirmation: false,
        resolutionContentMode: "close" as const,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onError: jest.fn(),
      };
      const renderer = create(React.createElement(TicketReasonActionForm, props));

      await act(async () => {
        renderer.update(React.createElement(TicketReasonActionForm, {
          ...props,
          ticket: {
            ...actionTicket,
            rootCause: "Lỗi cấu hình",
            workaround: "Khởi động lại",
            resolution: "Đã sửa cấu hình",
          },
        }));
      });

      expect(renderer.root.findByProps({ id: "ticket-root-cause" }).props.value).toBe("Lỗi cấu hình");
      expect(renderer.root.findByProps({ id: "ticket-workaround" }).props.value).toBe("Khởi động lại");
      expect(renderer.root.findByProps({ id: "ticket-resolution" }).props.value).toBe("Đã sửa cấu hình");
      renderer.unmount();
    });

    it("closes with only the final resolution", async () => {
      const onSubmit = jest.fn().mockResolvedValue(undefined);
      let renderer: ReturnType<typeof create>;
      await act(async () => {
        renderer = create(React.createElement(TicketReasonActionForm, {
          ticket: actionTicket,
          title: "Đóng phiếu yêu cầu",
          submitLabel: "Đóng phiếu yêu cầu",
          placeholder: "Ghi chú",
          reasonRequired: false,
          requireConfirmation: false,
          resolutionContentMode: "close",
          onBack: jest.fn(),
          onSubmit,
          onSuccess: jest.fn(),
          onError: jest.fn(),
        }));
      });

      await act(async () => {
        renderer!.root.findByProps({ id: "ticket-resolution" }).props.onChange({ target: { value: "Đã khắc phục" } });
      });
      await act(async () => {
        renderer!.root.findAllByType("button").find((button) => button.props.iconName === "Completed")?.props.onClick();
        await Promise.resolve();
      });

      expect(onSubmit).toHaveBeenCalledWith(42, "", '"9"', undefined, {
        rootCause: undefined,
        workaround: undefined,
        resolution: "Đã khắc phục",
      });
      renderer!.unmount();
    });

    it.each(["Close", "Approve", "Escalate"] as const)(
      "resolves, stores and forwards the %s response",
      async (action) => {
        const gateway: ITicketWorkflowFormGateway = {
          resolveForAction: jest.fn().mockResolvedValue({
            templateCode: `${action.toUpperCase()}-DEFAULT`,
            version: 1,
            name: `${action} form`,
            action,
            fields: [{ fieldCode: "Evidence", label: "Evidence", type: "MultipleLines", required: true }],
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
            ticket: actionTicket,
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
          ticket: actionTicket,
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
          ticket: actionTicket,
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
          ticket: actionTicket,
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

  describe("TicketScopeCorrectionForm", () => {
    it("preserves existing canonical Project and Device while the initial catalogs load", async () => {
      const ticket: ITicket = {
        id: 18,
        ticketNumber: "TSS-202608-0018",
        source: "Portal",
        status: "New",
        summary: "OutOfScope ticket",
        requesterEmail: "tester02@ctin.vn",
        customerId: 52,
        supportProjectId: 101,
        assetId: 901,
        version: '"4"',
      };
      const catalogAdapter = {
        loadCustomers: jest.fn().mockResolvedValue([]),
        loadCustomersForScopeCorrection: jest.fn().mockResolvedValue([{ id: 52, label: "Customer 52" }]),
        loadProjects: jest.fn().mockResolvedValue([]),
        loadProjectsForScopeCorrection: jest.fn().mockResolvedValue([{ id: 101, customerId: 52, label: "Project 101" }]),
        loadDevices: jest.fn().mockResolvedValue([{ id: 901, label: "Device 901", serialNumber: "SN-901" }]),
      } as any;

      let renderer: ReturnType<typeof create>;
      await act(async () => {
        renderer = create(React.createElement(TicketScopeCorrectionForm, {
          ticket,
          catalogAdapter,
          onBack: jest.fn(),
          onSubmit: jest.fn(),
          onSuccess: jest.fn(),
          onError: jest.fn(),
        }));
        await new Promise((resolve) => setTimeout(resolve, 10));
      });

      const dropdowns = renderer!.root.findAllByType("dropdown-field" as any);
      expect(dropdowns.map((field) => field.props.value)).toEqual(["52", "101", "901"]);
      expect(catalogAdapter.loadCustomersForScopeCorrection).toHaveBeenCalledTimes(1);
      expect(catalogAdapter.loadProjectsForScopeCorrection).toHaveBeenCalledWith(52);
      expect(catalogAdapter.loadCustomers).not.toHaveBeenCalled();
      expect(catalogAdapter.loadProjects).not.toHaveBeenCalled();
      expect(catalogAdapter.loadDevices).toHaveBeenCalledWith(101);
      renderer!.unmount();
    });
  });

  describe("TicketTechnicalClassificationForm SLA-scoped Severity", () => {
    it("shows only severities returned by the current Project SLA coverage", () => {
      const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
        values: { severityId: 1, ticketType: "Incident", priority: "P1" },
        originalSeverityId: 1,
        originalSeverityLabel: "Mức 1",
        severities: [{ id: 3, code: "SVRT-03", label: "Cao" }],
        ticketTypes: [],
        onChange: jest.fn(),
      }));

      const severityField = renderer.root.findAllByProps({ "data-component": "dropdown-field" })[0];
      expect(severityField.props.options).toEqual([
        { value: "3", label: "Cao" },
      ]);
      expect(severityField.props.options).not.toEqual(expect.arrayContaining([
        expect.objectContaining({ value: "1" }),
      ]));
      expect(severityField.props.value).toBe("");
      renderer.unmount();
    });

    it("does not expose the raw Severity ID while Project SLA coverage is loading", () => {
      const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
        values: { severityId: 1, ticketType: "Incident", priority: "P1" },
        severities: [],
        ticketTypes: [],
        isLoadingSeverities: true,
        onChange: jest.fn(),
      }));

      const severityField = renderer.root.findAllByProps({ "data-component": "dropdown-field" })[0];
      expect(severityField.props.value).toBe("");
      expect(severityField.props.disabled).toBe(true);
      renderer.unmount();
    });

    it("disables Severity selection and explains when the Project has no effective mapping", () => {
      const message = "Dự án PRJ-01 chưa có mapping SLA đang hiệu lực.";
      const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
        values: { severityId: 1, ticketType: "Incident", priority: "P1" },
        severities: [],
        ticketTypes: [],
        severityConfigurationMessage: message,
        onChange: jest.fn(),
      }));

      expect(renderer.root.findAllByProps({ "data-component": "dropdown-field" })[0].props.disabled).toBe(true);
      expect(renderer.root.findByProps({ "data-component": "inline-alert" }).props.message).toBe(message);
      renderer.unmount();
    });

    it("uses the resolved severity Level in the changed-severity summary", () => {
      const renderer = create(React.createElement(TicketTechnicalClassificationForm, {
        values: { severityId: 15, ticketType: "Incident", priority: "P2" },
        originalSeverityId: 1,
        originalSeverityLabel: "SVRT-01",
        severities: [{ id: 15, code: "SVRT-15", label: "Mức 15" }],
        ticketTypes: [],
        severityDisplayOverride: "15",
        onChange: jest.fn(),
      }));

      expect(JSON.stringify(renderer.toJSON())).toContain("Giá trị mới:");
      expect(JSON.stringify(renderer.toJSON())).toContain("15");
      renderer.unmount();
    });
  });

  describe("TicketWorklogForm", () => {
    const ticket: ITicket = {
      id: 61,
      ticketNumber: "TSS-202609-0061",
      source: "Portal",
      status: "InProgress",
      summary: "Worklog Test",
      requesterEmail: "requester@ctin.vn",
      version: '"3"',
    };

    it("renders worklog form with quick duration presets and dropzone", () => {
      const renderer = create(React.createElement(TicketWorklogForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onWarning: jest.fn(),
        onError: jest.fn(),
      }));

      const tree = JSON.stringify(renderer.toJSON());
      expect(tree).toContain("Ghi nhận nhật ký xử lý");
      expect(tree).toContain("Thời lượng xử lý");
      expect(tree).toContain("15p");
      expect(tree).toContain("30p");
      expect(tree).toContain("1 giờ");
      expect(tree).toContain("Kéo thả tệp vào đây hoặc");
      renderer.unmount();
    });

    it("selects quick duration preset to fill duration input", async () => {
      const renderer = create(React.createElement(TicketWorklogForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onWarning: jest.fn(),
        onError: jest.fn(),
      }));

      const durationButton = renderer.root.findAllByType("button").find((btn) => btn.props.children === "30p");
      expect(durationButton).toBeDefined();

      await act(async () => {
        durationButton?.props.onClick();
      });

      const durationInput = renderer.root.findByProps({ id: "ticket-worklog-duration" });
      expect(durationInput.props.value).toBe("30");
      renderer.unmount();
    });

    it("submits with auto-committed link if URL field has value without clicking Add", async () => {
      const onSubmit = jest.fn().mockResolvedValue(undefined);
      const onSuccess = jest.fn();
      const renderer = create(React.createElement(TicketWorklogForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit,
        onSuccess,
        onWarning: jest.fn(),
        onError: jest.fn(),
      }));

      const textarea = renderer.root.findByProps({ id: "ticket-worklog-content" });
      const durationInput = renderer.root.findByProps({ id: "ticket-worklog-duration" });
      const linkInput = renderer.root.findByProps({ id: "ticket-worklog-link" });

      await act(async () => {
        textarea.props.onChange({ target: { value: "Đã khắc phục xong sự cố nguồn" } });
        durationInput.props.onChange({ target: { value: "45" } });
        linkInput.props.onChange({ target: { value: "https://support.ctin.vn/kb/123" } });
      });

      const submitButton = renderer.root.findAllByType("button").find((btn) => btn.props.iconName === "AddNotes");
      expect(submitButton).toBeDefined();

      await act(async () => {
        await submitButton?.props.onClick();
      });

      expect(onSubmit).toHaveBeenCalledWith(
        61,
        expect.objectContaining({
          content: "Đã khắc phục xong sự cố nguồn",
          durationMinutes: 45,
          links: [{ url: "https://support.ctin.vn/kb/123", label: undefined }],
        }),
        '"3"'
      );
      expect(onSuccess).toHaveBeenCalledWith("Đã ghi nhận nhật ký xử lý.");
      renderer.unmount();
    });

    it("shows validation error when content is empty", async () => {
      const onSubmit = jest.fn();
      const renderer = create(React.createElement(TicketWorklogForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit,
        onSuccess: jest.fn(),
        onWarning: jest.fn(),
        onError: jest.fn(),
      }));

      const submitButton = renderer.root.findAllByType("button").find((btn) => btn.props.iconName === "AddNotes");
      await act(async () => {
        await submitButton?.props.onClick();
      });

      expect(onSubmit).not.toHaveBeenCalled();
      const errorText = renderer.root.findByProps({ role: "alert" });
      expect(errorText.props.children).toBe("Vui lòng nhập nội dung nhật ký xử lý.");
      renderer.unmount();
    });
  });
});
