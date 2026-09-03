/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { useVendorCommunicationProfileVM } from "@features/ticketCommunication/viewmodels/useVendorCommunicationProfileVM";

describe("useVendorCommunicationProfileVM", () => {
  it("loads the approved mailbox catalog and exposes activation readiness", async () => {
    const service = {
      listApprovedMailboxes: jest.fn().mockResolvedValue([{ address: "noc@ctin.vn", label: "NOC" }]),
      save: jest.fn().mockResolvedValue({
        profile: { id: 1, version: "1", isActive: false },
        readiness: { ready: false, reasons: ["Mailbox listener chưa khỏe."] },
      }),
    };
    let state: ReturnType<typeof useVendorCommunicationProfileVM> | undefined;
    const ticketScope = { ticketId: 1, ticketCode: "TSS-1" };
    const Probe: React.FC = () => {
      state = useVendorCommunicationProfileVM(service as any, "admin@ctin.vn", ticketScope);
      return null;
    };

    await act(async () => { create(<Probe />); });
    expect(state?.approvedMailboxes).toEqual([{ address: "noc@ctin.vn", label: "NOC" }]);
    expect(state?.loadingMailboxes).toBe(false);

    await act(async () => {
      await state?.save({
        profileKey: "CISCO", profileName: "Cisco", vendorId: 8,
        to: [{ address: "tac@vendor.example", source: "Profile" }], cc: [], replyTo: [],
        senderMailbox: "noc@ctin.vn", scopeType: "Global", priority: 1, isActive: true,
      });
    });
    expect(state?.readiness).toEqual({ ready: false, reasons: ["Mailbox listener chưa khỏe."] });
  });
});
