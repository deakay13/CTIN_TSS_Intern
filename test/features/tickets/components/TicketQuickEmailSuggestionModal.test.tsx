/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create, ReactTestInstance } from "react-test-renderer";

import { TicketQuickEmailSuggestionModal } from "@features/tickets/components/TicketForm/TicketQuickEmailSuggestionModal";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: any) => require("react").createElement("span", props),
}));

jest.mock("@core/ui/Modal", () => ({
  Modal: ({ isOpen, title, children, footer }: any) => {
    if (!isOpen) return null;
    return require("react").createElement(
      "div",
      { "data-testid": "mock-modal", title },
      children,
      footer
    );
  },
}));

const customers = [
  { id: 1, code: "KH-VNPT", label: "Công ty VNPT", email: "contact@vnpt.vn" },
  { id: 2, code: "MOBIFONE", label: "Mobifone", email: "contact@mobifone.vn" },
];

// ActionButton is exported as React.memo(...); react-test-renderer's findByType
// unwraps memo to the inner component, so matching by the imported reference
// fails. Match by iconName/label (the same idiom used elsewhere in this repo,
// e.g. Tickets.test.ts) instead.
function findSubmitButton(root: ReactTestInstance): ReactTestInstance {
  return root.findByProps({ iconName: "Add" });
}

describe("TicketQuickEmailSuggestionModal", () => {
  it("does not render when isOpen is false", () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    const renderer = create(
      <TicketQuickEmailSuggestionModal
        isOpen={false}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );

    expect(renderer.root.findAllByProps({ "data-testid": "mock-modal" })).toHaveLength(0);
  });

  it("renders with initialEmail prefilled and validates required fields", async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    const renderer = create(
      <TicketQuickEmailSuggestionModal
        isOpen={true}
        initialEmail="initial@customer.vn"
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );

    const emailInput = renderer.root.findByProps({ id: "quick-email-suggestion-email" });
    expect(emailInput.props.value).toBe("initial@customer.vn");

    // Click submit without filling Tên hiển thị — validation should block onSubmit
    await act(async () => {
      await findSubmitButton(renderer.root).props.onClick();
    });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("prefills Tên hiển thị and Email when a Mã khách hàng is selected, and keeps fields editable", async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn().mockResolvedValue(undefined);

    const renderer = create(
      <TicketQuickEmailSuggestionModal
        isOpen={true}
        customers={customers}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );

    const codeDropdown = renderer.root.findByProps({ label: "Mã khách hàng" });
    await act(async () => {
      codeDropdown.props.onChange("KH-VNPT");
    });

    const nameInput = renderer.root.findByProps({ id: "quick-email-suggestion-name" });
    const emailInput = renderer.root.findByProps({ id: "quick-email-suggestion-email" });
    expect(nameInput.props.value).toBe("Công ty VNPT");
    expect(emailInput.props.value).toBe("contact@vnpt.vn");

    // User can still edit the prefilled email/name
    await act(async () => {
      emailInput.props.onChange({ target: { value: "edited@vnpt.vn" } });
    });
    const emailInputAfterEdit = renderer.root.findByProps({ id: "quick-email-suggestion-email" });
    expect(emailInputAfterEdit.props.value).toBe("edited@vnpt.vn");

    await act(async () => {
      await findSubmitButton(renderer.root).props.onClick();
    });

    expect(onSubmit).toHaveBeenCalledWith({
      email: "edited@vnpt.vn",
      displayName: "Công ty VNPT",
      customerCode: "KH-VNPT",
    });
  });

  it("submits without a customerCode when no Mã khách hàng was selected", async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn().mockResolvedValue(undefined);

    const renderer = create(
      <TicketQuickEmailSuggestionModal
        isOpen={true}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );

    const nameInput = renderer.root.findByProps({ id: "quick-email-suggestion-name" });
    const emailInput = renderer.root.findByProps({ id: "quick-email-suggestion-email" });
    await act(async () => {
      nameInput.props.onChange({ target: { value: "Nguyễn Văn A" } });
      emailInput.props.onChange({ target: { value: "a@customer.vn" } });
    });

    await act(async () => {
      await findSubmitButton(renderer.root).props.onClick();
    });

    expect(onSubmit).toHaveBeenCalledWith({
      email: "a@customer.vn",
      displayName: "Nguyễn Văn A",
      customerCode: undefined,
    });
  });

  it("prefills initialDisplayName when provided", () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    const renderer = create(
      <TicketQuickEmailSuggestionModal
        isOpen={true}
        initialEmail="user@ctin.vn"
        initialDisplayName="Trần Văn C"
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );

    const nameInput = renderer.root.findByProps({ id: "quick-email-suggestion-name" });
    const emailInput = renderer.root.findByProps({ id: "quick-email-suggestion-email" });
    expect(nameInput.props.value).toBe("Trần Văn C");
    expect(emailInput.props.value).toBe("user@ctin.vn");
  });
});
