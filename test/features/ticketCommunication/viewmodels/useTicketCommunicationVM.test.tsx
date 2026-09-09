/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";
import type { ITicketCommunicationThread } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { useTicketCommunicationVM } from "@features/ticketCommunication/viewmodels/useTicketCommunicationVM";

describe("useTicketCommunicationVM", () => {
  it("marks the viewed thread read with its observed version and retries a failed message", async () => {
    const thread = {
      id: 1, version: "4", threadKey: "TKT-10-CUSTOMER", ticketId: 10, audience: "Customer",
      senderMailbox: "flow.erp@ctin.vn", status: "Active", hasNewInbound: true, idempotencyKey: "open",
    } as ITicketCommunicationThread;
    const runtime: ITicketCommunicationUiRuntime = {
      actorEmail: "agent@ctin.vn",
      loadOverview: jest.fn().mockResolvedValue({
        state: "Available", customerThread: thread, vendorThreads: [], vendorProfiles: [],
        canOpenCustomer: true, canOpenVendor: false, canSendCustomer: true, canSendVendor: false, canReconcileMessages: true,
      }),
      loadMessages: jest.fn().mockResolvedValue([]),
      openCustomer: jest.fn(), openVendor: jest.fn(), send: jest.fn(),
      reconcile: jest.fn(),
      retry: jest.fn().mockResolvedValue({ messageKey: "MSG-1", deliveryStatus: "Sent" }),
      markRead: jest.fn().mockResolvedValue({ ...thread, version: "5", hasNewInbound: false }),
    };
    let vm: ReturnType<typeof useTicketCommunicationVM> | undefined;
    const Probe: React.FC = () => { vm = useTicketCommunicationVM(10, runtime); return null; };

    await act(async () => { create(<Probe />); });
    expect(runtime.markRead).toHaveBeenCalledWith({ threadId: 1, expectedVersion: "4" });
    expect(vm?.customerThread?.hasNewInbound).toBe(false);

    await act(async () => { await vm?.retry("MSG-1"); });
    expect(runtime.retry).toHaveBeenCalledWith({ threadId: 1, messageKey: "MSG-1" });
    expect(vm?.sendNotice).toBe("Email đã được gửi lại.");
  });
});
