/** @jest-environment jsdom */
import * as React from "react";
import { create } from "react-test-renderer";
import { DefaultButton } from "@fluentui/react";

import { CommunicationThreadView } from "@features/ticketCommunication/components/CommunicationThreadView";
import type { ITicketCommunicationMessage, ITicketCommunicationThread } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";

describe("CommunicationThreadView", () => {
  it("exposes an accessible retry action only for a failed outbound message", () => {
    const thread = {
      id: 1, version: "1", threadKey: "TKT-1-CUSTOMER", ticketId: 1, audience: "Customer",
      senderMailbox: "flow.erp@ctin.vn", status: "Active", hasNewInbound: false, idempotencyKey: "open",
    } as ITicketCommunicationThread;
    const message = {
      id: 1, version: "1", messageKey: "MSG-1", threadId: 1, threadKey: thread.threadKey, ticketId: 1,
      direction: "Outbound", fromAddress: "flow.erp@ctin.vn", to: [{ address: "customer@example.com", source: "Manual" }],
      cc: [], replyTo: [], subject: "Cập nhật", bodyPreview: "Nội dung", attachments: [],
      archiveStatus: "Succeeded", archiveRetryCount: 0, deliveryStatus: "Failed", references: [],
      occurredAt: "2026-09-02T00:00:00.000Z", correlationId: "corr", idempotencyKey: "send",
    } as ITicketCommunicationMessage;
    const retry = jest.fn();
    const renderer = create(<CommunicationThreadView
      thread={thread} messages={[message]} loading={false} onRetry={jest.fn()}
      canRetryMessage onRetryMessage={retry}
    />);
    const button = renderer.root.findByType(DefaultButton);
    expect(button.props.ariaLabel).toBe("Gửi lại email: Cập nhật");
    button.props.onClick();
    expect(retry).toHaveBeenCalledWith("MSG-1");
  });
});
