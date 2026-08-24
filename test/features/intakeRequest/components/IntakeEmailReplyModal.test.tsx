/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";

import type { IIntakeEmailReplyRuntime } from
  "@features/intakeRequest/contracts/IIntakeEmailReply";
import { IntakeEmailReplyModal } from
  "@features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal";
import { useIntakeEmailReplyVM } from
  "@features/intakeRequest/viewmodels/useIntakeEmailReplyVM";

jest.mock("@features/intakeRequest/viewmodels/useIntakeEmailReplyVM");
jest.mock("@core/ui/Modal/Modal", () => ({
  __esModule: true,
  default: (props: any) => (
    <section data-testid="modal">
      <h1>{props.title}</h1>
      {props.children}
      <footer>{props.footer}</footer>
    </section>
  ),
}));
jest.mock("@core/ui/buttons/ActionButton", () => ({
  __esModule: true,
  default: (props: any) => (
    <button
      data-label={props.label}
      disabled={props.disabled || props.loading}
      onClick={props.onClick}
    >
      {props.label}
    </button>
  ),
}));
jest.mock("@core/ui/fields/DropdownField", () => ({
  __esModule: true,
  default: (props: any) => (
    <select
      aria-label={props.label}
      disabled={props.disabled}
      value={props.value || ""}
      onChange={(event) => props.onChange(event.target.value)}
    >
      <option value="">{props.placeholder}</option>
      {props.options.map((option: any) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  ),
}));
jest.mock("@core/ui/fields/CustomTextField", () => ({
  __esModule: true,
  default: (props: any) => (
    <input
      aria-label={props.label}
      type={props.type}
      value={props.value}
      disabled={props.disabled}
      onChange={(event) => props.onChange(event.target.value)}
    />
  ),
}));
jest.mock("@core/ui/fields/Textarea", () => ({
  __esModule: true,
  default: (props: any) => (
    <textarea
      aria-label={props.label}
      value={props.value}
      disabled={props.disabled}
      onChange={(event) => props.onChange(event.target.value)}
    />
  ),
}));
jest.mock("@core/ui/InlineAlert/InlineAlert", () => ({
  __esModule: true,
  default: (props: any) => props.message
    ? <div role="alert" data-alert-type={props.type}>{props.message}</div>
    : null,
}));

const runtime: IIntakeEmailReplyRuntime = {
  status: "ready",
  retry: jest.fn(),
};

const vm = {
  choices: [{
    key: "template-1",
    name: "Mẫu xác nhận",
    scopeLabel: "Khách hàng: CUST-01",
    subject: "Đã tiếp nhận",
    body: "Nội dung",
  }],
  selectedTemplateKey: "template-1",
  recipientEmail: "khachhang@example.com",
  subject: "Đã tiếp nhận",
  body: "Nội dung",
  isLoading: false,
  isSending: false,
  isSendLocked: false,
  canSend: true,
  canRetry: false,
  error: undefined as string | undefined,
  warning: undefined as string | undefined,
  success: undefined as string | undefined,
  fieldErrors: {} as Record<string, string | undefined>,
  setRecipientEmail: jest.fn(),
  setSubject: jest.fn(),
  setBody: jest.fn(),
  selectTemplate: jest.fn(),
  retry: jest.fn(),
  send: jest.fn(),
};

describe("IntakeEmailReplyModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useIntakeEmailReplyVM as jest.Mock).mockReturnValue(vm);
  });

  it("renders Vietnamese form labels and the recommended FRM choice", () => {
    const renderer = create(
      <IntakeEmailReplyModal
        isOpen
        onClose={jest.fn()}
        runtime={runtime}
      />,
    );

    expect(renderer.root.findByType("h1").children.join("")).toBe("Phản hồi email cho khách hàng");
    expect(renderer.root.findByProps({ "aria-label": "Mẫu email" }).props.value).toBe("template-1");
    expect(JSON.stringify(renderer.toJSON())).toContain("Mẫu xác nhận — Khách hàng: CUST-01");
    expect(renderer.root.findByProps({ "aria-label": "Email người nhận" }).props.type).toBe("email");
    expect(renderer.root.findByProps({ "aria-label": "Nội dung email" })).toBeDefined();
  });

  it("delegates cancel without writing reply state", async () => {
    const onClose = jest.fn();
    const renderer = create(
      <IntakeEmailReplyModal isOpen onClose={onClose} runtime={runtime} />,
    );

    await act(async () => {
      await renderer.root.findByProps({ "data-label": "Hủy" }).props.onClick();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(vm.send).not.toHaveBeenCalled();
  });

  it("disables all input controls when no template choices are available", () => {
    (useIntakeEmailReplyVM as jest.Mock).mockReturnValue({
      ...vm,
      choices: [],
      selectedTemplateKey: undefined,
      isLoading: false,
      canSend: false,
      error: "Phiếu chưa được phân công kỹ sư xử lý. Vui lòng phân công trước khi gửi email.",
    });
    const renderer = create(
      <IntakeEmailReplyModal isOpen onClose={jest.fn()} runtime={runtime} />,
    );

    expect(renderer.root.findByProps({ "aria-label": "Mẫu email" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "aria-label": "Email người nhận" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "aria-label": "Tiêu đề email" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "aria-label": "Nội dung email" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ "data-label": "Gửi email" }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ role: "alert" }).children.join("")).toContain("Phiếu chưa được phân công kỹ sư");
  });
});
