/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { MessageBar, PrimaryButton, TextField } from "@fluentui/react";

import { CommunicationComposeForm, type ICommunicationComposeDraft } from "@features/ticketCommunication/components/CommunicationComposeForm";
import type { ITicketCommunicationThread } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn() }),
}));

const thread: ITicketCommunicationThread = {
  id: 1, version: "1", threadKey: "TKT-1-CUSTOMER", ticketId: 1, audience: "Customer",
  senderMailbox: "flow.erp@ctin.vn", status: "Active", hasNewInbound: false, idempotencyKey: "open",
};

describe("CommunicationComposeForm", () => {
  it("shows a validation summary and requires a confirmation step", async () => {
    const onSend = jest.fn().mockResolvedValue(undefined);
    let renderer!: ReturnType<typeof create>;
    act(() => { renderer = create(<CommunicationComposeForm thread={thread} requesterEmail="customer@example.com" sending={false} onSend={onSend} />); });
    act(() => renderer.root.findByType(PrimaryButton).props.onClick());
    expect(renderer.root.findByType(MessageBar).props.children).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "strong" }),
      expect.objectContaining({ type: "ul" }),
    ]));
    expect(onSend).not.toHaveBeenCalled();

    const fields = renderer.root.findAllByType(TextField);
    const subject = fields.find((field) => field.props.label === "Tiêu đề");
    const body = fields.find((field) => field.props.label === "Nội dung");
    act(() => { subject?.props.onChange(undefined, "Cập nhật phiếu"); body?.props.onChange(undefined, "Nội dung gửi"); });
    act(() => renderer.root.findByType(PrimaryButton).props.onClick());
    expect(renderer.root.findByProps({ role: "status" }).findByType("strong").children).toEqual(["Xác nhận trước khi gửi"]);
    expect(onSend).not.toHaveBeenCalled();
    await act(async () => { await renderer.root.findByType(PrimaryButton).props.onClick(); });
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ to: ["customer@example.com"], subject: "Cập nhật phiếu" }));
  });

  it("keeps From and Reply-To read-only", () => {
    const renderer = create(<CommunicationComposeForm thread={thread} requesterEmail="customer@example.com" sending={false} onSend={jest.fn()} />);
    expect(renderer.root.findAllByType(TextField).filter((field) => ["Từ", "Reply-To"].indexOf(field.props.label) >= 0).every((field) => field.props.readOnly)).toBe(true);
  });

  it("emits and restores a draft when the selected thread changes", () => {
    let savedDraft: ICommunicationComposeDraft | undefined;
    const renderer = create(<CommunicationComposeForm
      thread={thread} requesterEmail="customer@example.com" sending={false}
      onDraftChange={(draft) => { savedDraft = draft; }} onSend={jest.fn()}
    />);
    const subject = renderer.root.findAllByType(TextField).find((field) => field.props.label === "Tiêu đề");
    act(() => subject?.props.onChange(undefined, "Bản nháp khách hàng"));
    expect(savedDraft).toMatchObject({ subject: "Bản nháp khách hàng", to: "customer@example.com" });

    const vendorThread = {
      ...thread, id: 2, threadKey: "TKT-1-VENDOR", audience: "Vendor" as const,
      vendorId: 8, mailboxProfileId: 3, senderMailbox: "noc@ctin.vn",
    };
    act(() => renderer.update(<CommunicationComposeForm thread={vendorThread} sending={false} onSend={jest.fn()} />));
    act(() => renderer.update(<CommunicationComposeForm
      thread={thread} requesterEmail="customer@example.com" sending={false} draft={savedDraft} onSend={jest.fn()}
    />));
    expect(renderer.root.findAllByType(TextField).find((field) => field.props.label === "Tiêu đề")?.props.value)
      .toBe("Bản nháp khách hàng");
  });
});
