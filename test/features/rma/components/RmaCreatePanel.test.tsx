/** @jest-environment jsdom */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { act, create } from "react-test-renderer";

import { RmaCreatePanel } from "@features/rma/components/RmaCreatePanel";
import { useRmaCreateVM } from "@features/rma/viewmodels/useRmaCreateVM";

jest.mock("@features/rma/viewmodels/useRmaCreateVM");

jest.mock("@core/ui/fields", () => {
  const ReactRuntime = require("react");
  const control = (name: string) => (props: any) => ReactRuntime.createElement("div", {
    ...props, "data-control": name, "data-label": props.label, "data-text": props.text,
  }, props.children || props.text);
  return {
    CustomTextField: control("CustomTextField"),
    DropdownField: control("DropdownField"),
    ConfirmDialog: control("ConfirmDialog"),
  };
});

jest.mock("@core/ui/buttons", () => {
  const ReactRuntime = require("react");
  return {
    ActionButton: (props: any) => ReactRuntime.createElement("button", {
      ...props, "data-control": "ActionButton", "data-label": props.label, "data-text": props.label,
    }, props.label),
  };
});

jest.mock("@core/ui/InlineAlert", () => {
  const ReactRuntime = require("react");
  return {
    InlineAlert: (props: any) => ReactRuntime.createElement("div", {
      "data-control": "InlineAlert",
      "data-message": props.message,
    }, props.message),
  };
});

jest.mock("@core/ui/Spinner", () => {
  const ReactRuntime = require("react");
  return {
    Spinner: (props: any) => ReactRuntime.createElement("div", {
      "data-control": "Spinner",
      "data-label": props.label,
    }, props.label),
  };
});

jest.mock("@core/ui/SidePanel", () => {
  const ReactRuntime = require("react");
  return {
    SidePanel: (props: any) => ReactRuntime.createElement(
      "section", {
        "data-control": "SidePanel",
        "data-header": props.title,
        "data-allow-fullscreen": props.allowFullscreen,
      },
      props.children, props.footer,
    ),
  };
});

jest.mock("@fluentui/react", () => {
  const ReactRuntime = require("react");
  const control = (name: string) => (props: any) => ReactRuntime.createElement("div", {
    ...props, "data-control": name, "data-label": props.label, "data-text": props.text,
  }, props.children || props.text);
  return {
    DatePicker: control("DatePicker"), DefaultButton: control("DefaultButton"),
    Dialog: control("Dialog"), DialogFooter: control("DialogFooter"), Dropdown: control("Dropdown"),
    Link: control("Link"), MessageBar: control("MessageBar"), Panel: (props: any) => ReactRuntime.createElement(
      "section", { "data-control": "Panel", "data-header": props.headerText },
      props.children, props.onRenderFooterContent?.(),
    ),
    PrimaryButton: control("PrimaryButton"), Text: control("Text"), TextField: control("TextField"),
    DialogType: { normal: 0 }, MessageBarType: { error: 1, warning: 2, success: 3, info: 4 }, PanelType: { medium: 2 },
  };
});

const vm = {
  state: "ready",
  prepared: {
    eligible: true,
    source: { ticketId: 42, ticketCode: "TKT-42", customerId: 2, customerCode: "CUS-2", projectId: 3, projectCode: "PRJ-3" },
    devices: [{ id: 501, code: "DEV-1", serialNumber: "OLD-1" }],
    owners: [{ id: 17, displayName: "Owner", email: "owner@ctin.vn" }],
    vendors: [{ id: 7, code: "V1", name: "Vendor" }], defaults: {},
    ticketDeviceId: 501,
    deviceOptions: [{ device: { id: 501, code: "DEV-1", serialNumber: "OLD-1", vendorId: 7 }, isTicketDevice: true, eligible: true }],
    existingTicketRmas: [{ id: 91, code: "RMA-91", oldDeviceId: 501, oldSerialSnapshot: "OLD-1", status: "Draft" }],
  },
  draft: { oldDeviceId: 501, ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-28", outcomeType: "Pending", vendorSrNumber: "", vendorRmaNumber: "", newSerialCandidate: "", notes: "", backfillReason: "" },
  selectedDevice: { name: "Router", serialNumber: "OLD-1" }, fieldErrors: {}, validationSummary: [],
  isDirty: false, isSubmitting: false, canBackfill: false,
  mode: "single", selectedDeviceIds: [501], bulkItemDrafts: {}, deviceSearch: "", includeUnavailable: false,
  filteredDeviceOptions: [], bulkResults: [], resultState: "none", confirmation: undefined, progress: undefined,
  projectDevicesState: "idle", projectDevicesError: undefined,
  discardSelectionConfirmation: false,
  setField: jest.fn(), selectDevice: jest.fn(), submit: jest.fn(), retry: jest.fn(), setMode: jest.fn(),
  toggleDevice: jest.fn(), setBulkItemField: jest.fn(), setDeviceSearch: jest.fn(), setIncludeUnavailable: jest.fn(),
  selectAllFiltered: jest.fn(), clearSelectedDevices: jest.fn(), cancelConfirmation: jest.fn(),
  confirmSubmit: jest.fn(), retryFailed: jest.fn(),
  cancelDiscardSelections: jest.fn(), confirmDiscardSelections: jest.fn(),
} as any;

describe("RmaCreatePanel", () => {
  it("allows the panel to expand to fullscreen", () => {
    const renderer = create(<RmaCreatePanel
      isOpen
      ticketId={42}
      actor={{} as any}
      service={{} as any}
      onDismiss={jest.fn()}
    />);

    expect(renderer.root.findByProps({ "data-control": "SidePanel" }).props["data-allow-fullscreen"]).toBe(true);
  });

  beforeEach(() => { (useRmaCreateVM as jest.Mock).mockReturnValue(vm); });

  test("shows a dedicated loading state and hides the form actions while preparing", () => {
    (useRmaCreateVM as jest.Mock).mockReturnValueOnce({ ...vm, state: "loading" });
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} onDismiss={jest.fn()}
    />);

    expect(renderer.root.findByProps({
      "data-control": "Spinner",
      "data-label": "Đang tải thông tin tạo RMA...",
    })).toBeDefined();
    expect(renderer.root.findAllByProps({ "data-label": "Ticket" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-text": "Tạo RMA cho OLD-1" })).toHaveLength(0);
  });

  test("renders visible labels, read-only Ticket scope and required RMA inputs", () => {
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} onDismiss={jest.fn()}
    />);
    const labels = renderer.root.findAll((node) => Boolean(node.props["data-label"]))
      .map((node) => node.props["data-label"]);
    expect(labels).toEqual(expect.arrayContaining([
      "Ticket", "Khách hàng", "Dự án", "Tên thiết bị cũ", "Serial cũ",
      "Tên thiết bị mới", "SN mới", "Mã RMA", "Mã SR",
      "Người phụ trách", "Hãng bảo hành", "Ngày tạo RMA", "Kết quả dự kiến",
    ]));
    expect(labels.indexOf("Tên thiết bị cũ")).toBeLessThan(labels.indexOf("Tên thiết bị mới"));
    expect(labels.indexOf("Serial cũ")).toBeLessThan(labels.indexOf("SN mới"));
    expect(labels.indexOf("Tên thiết bị mới")).toBeLessThan(labels.indexOf("Mã RMA"));
    expect(labels.indexOf("SN mới")).toBeLessThan(labels.indexOf("Mã SR"));
    expect(labels.indexOf("Mã RMA")).toBeLessThan(labels.indexOf("Người phụ trách"));
    expect(renderer.root.findByProps({ "data-label": "Mã RMA" }).props.required).toBe(true);
    expect(renderer.root.findByProps({ "data-label": "Mã SR" }).props.required).toBe(true);
    expect(renderer.root.findByProps({ "data-text": "Tạo RMA cho OLD-1" }).props.disabled).toBe(false);
  });

  test("keeps the explicit Ticket/SLA warning and replacement milestone guidance in source", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "src/features/rma/components/RmaCreatePanel.tsx"), "utf8");
    expect(source).toContain("Tạo RMA không tự chuyển Ticket sang Waiting và không tự tạm dừng SLA.");
    expect(source).toContain("Serial thiết bị mới bắt buộc tại mốc");
    expect(source).toContain("Tóm tắt lỗi biểu mẫu");
    expect(source).toContain("Bỏ nội dung đang nhập?");
    expect(source).toContain("RMA_TICKET_NOT_IN_PROGRESS");
  });

  test("shows the new Device fields in the single-device form", () => {
    (useRmaCreateVM as jest.Mock).mockReturnValueOnce({
      ...vm,
      draft: { ...vm.draft, outcomeType: "Replacement", newSerialCandidate: "NEW-01" },
    });
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} onDismiss={jest.fn()}
    />);

    expect(renderer.root.findByProps({ "data-label": "SN mới" }).props.value).toBe("NEW-01");
    expect(renderer.root.findByProps({ "data-label": "Tên thiết bị mới" }).props.value).toBe("Router");
    const labels = renderer.root.findAll((node) => Boolean(node.props["data-label"]))
      .map((node) => node.props["data-label"]);
    expect(labels.indexOf("SN mới")).toBeLessThan(labels.indexOf("Mã SR"));
    expect(labels.indexOf("Tên thiết bị mới")).toBeLessThan(labels.indexOf("Mã RMA"));
  });

  test("renders validation summary errors through the core InlineAlert", () => {
    (useRmaCreateVM as jest.Mock).mockReturnValueOnce({
      ...vm,
      fieldErrors: { oldDeviceId: "Chọn thiết bị cũ." },
      validationSummary: ["Chọn thiết bị cũ."],
    });
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} onDismiss={jest.fn()}
    />);

    expect(renderer.root.findByProps({ "data-control": "InlineAlert", "data-message": "Vui lòng kiểm tra các trường sau." })).toBeDefined();
    expect(JSON.stringify(renderer.toJSON())).toContain("Chọn thiết bị cũ.");
  });

  test("renders creation modes, Ticket Device safety copy and history without alternative-device selection", () => {
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} bulkService={{} as any} onDismiss={jest.fn()}
    />);
    const content = JSON.stringify(renderer.toJSON());
    expect(content).toContain("Một thiết bị");
    expect(content).toContain("Nhiều thiết bị");
    expect(content).toContain("Thiết bị của Ticket");
    expect(content).toContain("RMA đã có của Ticket");
    expect(content).toContain("RMA-91");
    expect(renderer.root.findAllByProps({ "data-text": "Chọn thiết bị khác trong dự án" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-label": "Chọn thiết bị khác" })).toHaveLength(0);
    expect(content).not.toContain("Nhập bù quy trình RMA");
    expect(renderer.root.findByProps({ "data-text": "Tạo RMA cho OLD-1" })).toBeDefined();
  });

  test("passes single-create success to the parent without rendering an inline success screen", () => {
    const onCreated = jest.fn();
    (useRmaCreateVM as jest.Mock).mockReturnValueOnce({
      ...vm,
      state: "success",
      successId: 31,
    });
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} onDismiss={jest.fn()} onCreated={onCreated}
    />);

    expect(useRmaCreateVM).toHaveBeenLastCalledWith(expect.objectContaining({ onSuccess: onCreated }));
    expect(renderer.root.findAllByProps({ "data-message": "Hồ sơ RMA đã được tạo thành công." })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-text": "Mở chi tiết RMA" })).toHaveLength(0);
  });

  test("renders bulk progress and partial result actions", () => {
    (useRmaCreateVM as jest.Mock).mockReturnValueOnce({
      ...vm,
      mode: "multiple",
      state: "success",
      progress: { completed: 2, total: 3 },
      resultState: "partial-success",
      bulkResults: [
        { deviceId: 501, kind: "created", rmaCase: { id: 31, code: "RMA-31", oldSerialSnapshot: "OLD-1" } },
        { deviceId: 502, kind: "failed", errorCode: "RMA_OPERATION_FAILED", message: "Không thể tạo" },
      ],
    });
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} bulkService={{} as any} onDismiss={jest.fn()} onOpenDetail={jest.fn()}
    />);
    const content = JSON.stringify(renderer.toJSON());
    expect(content).toContain("Đã tạo một phần");
    expect(content).toContain("RMA-31");
    expect(content).toContain("Thử lại các thiết bị lỗi");
  });

  test("announces bulk progress before the first result is available", () => {
    (useRmaCreateVM as jest.Mock).mockReturnValueOnce({
      ...vm,
      mode: "multiple",
      state: "submitting",
      isSubmitting: true,
      progress: { completed: 0, total: 3 },
      bulkResults: [],
    });
    const renderer = create(<RmaCreatePanel
      isOpen ticketId={42} actor={{ email: "user@ctin.vn", displayName: "A" }}
      service={{} as any} bulkService={{} as any} onDismiss={jest.fn()}
    />);

    const status = renderer.root.findByProps({ role: "status" });
    expect(status.children.join("")).toContain("Đang tạo 0/3 hồ sơ RMA");
  });
});
