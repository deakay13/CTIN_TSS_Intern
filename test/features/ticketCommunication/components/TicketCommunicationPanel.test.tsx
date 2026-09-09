/** @jest-environment jsdom */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { act, create } from "react-test-renderer";
import { MessageBar, Pivot } from "@fluentui/react";

import { TicketCommunicationPanel } from "@features/ticketCommunication/components/TicketCommunicationPanel";
import type { ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";

const runtime = (state: "Available" | "Forbidden" | "Unavailable"): ITicketCommunicationUiRuntime => ({
  actorEmail: "agent@ctin.vn",
  loadOverview: jest.fn().mockResolvedValue({
    state,
    vendorThreads: [],
    vendorProfiles: [],
    canOpenCustomer: true,
    canOpenVendor: false,
    canSendCustomer: true,
    canSendVendor: false,
    canReconcileMessages: false,
    reason: state === "Available" ? undefined : "Không sẵn sàng",
  }),
  loadMessages: jest.fn().mockResolvedValue([]),
  openCustomer: jest.fn(),
  openVendor: jest.fn(),
  send: jest.fn(),
  retry: jest.fn(),
  reconcile: jest.fn(),
  markRead: jest.fn(),
});

describe("TicketCommunicationPanel", () => {
  it("renders independent Customer and Vendor tabs when access is available", async () => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <TicketCommunicationPanel
          ticketId={1}
          requesterEmail="customer@example.com"
          runtime={runtime("Available")}
        />,
      );
    });
    const pivot = renderer.root.findByType(Pivot);
    expect(pivot.props.selectedKey).toBe("Customer");
    expect(React.Children.toArray(pivot.props.children).map((item: any) => item.props.itemKey)).toEqual([
      "Customer",
      "Vendor",
    ]);
  });

  it.each(["Forbidden", "Unavailable"] as const)(
    "renders an explicit %s state without message metadata",
    async (state) => {
      let renderer!: ReturnType<typeof create>;
      await act(async () => {
        renderer = create(<TicketCommunicationPanel ticketId={1} runtime={runtime(state)} />);
      });
      expect(renderer.root.findByType(MessageBar).props.children).toMatch(
        state === "Forbidden" ? /không có quyền/i : /Không sẵn sàng/,
      );
    },
  );

  it("declares mobile, tablet and desktop layout checkpoints", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/ticketCommunication/styles/TicketCommunication.module.scss"),
      "utf8",
    );
    expect(css).toContain("@media (max-width: 768px)");
    expect(css).toContain("@media (max-width: 1024px)");
    expect(css).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(css).toContain("@media (min-width: 1025px)");
    expect(css).toMatch(/grid-template-columns:[^;]+;/);
  });

  it("renders VendorCommunicationProfileManager in Vendor tab only when authorized", async () => {
    const listApprovedMailboxes = jest.fn().mockResolvedValue([{ address: "noc@ctin.vn", label: "NOC" }]);
    const profileService = { listApprovedMailboxes, save: jest.fn() };
    const customRuntime: ITicketCommunicationUiRuntime = {
      actorEmail: "lead@ctin.vn",
      profileService: profileService as any,
      loadOverview: jest.fn().mockResolvedValue({
        state: "Available",
        vendorThreads: [],
        vendorProfiles: [
          {
            id: 10,
            profileKey: "V1",
            profileName: "Vendor 1",
            vendorId: 5,
            to: [],
            cc: [],
            replyTo: [],
            senderMailbox: "noc@ctin.vn",
            scopeType: "Global",
            priority: 1,
            isActive: true,
            version: "v1",
          },
        ],
        canOpenCustomer: true,
        canOpenVendor: true,
        canSendCustomer: true,
        canSendVendor: true,
        canReconcileMessages: false,
        canConfigureProfile: true,
        ticketScope: { ticketId: 1, ticketCode: "TSS-1", vendorId: 5 },
      }),
      loadMessages: jest.fn().mockResolvedValue([]),
      openCustomer: jest.fn(),
      openVendor: jest.fn(),
      send: jest.fn(),
      retry: jest.fn(),
      reconcile: jest.fn(),
      markRead: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(<TicketCommunicationPanel ticketId={1} runtime={customRuntime} />);
    });

    // In Customer tab by default, profile manager not rendered
    expect(renderer.root.findAllByProps({ "data-testid": "vendor-profile-manager" }).length).toBe(0);

    // Switch to Vendor tab
    const pivot = renderer.root.findByType(Pivot);
    await act(async () => {
      pivot.props.onLinkClick({ props: { itemKey: "Vendor" } });
    });

    // Profile manager should now be rendered
    expect(renderer.root.findAllByProps({ "data-testid": "vendor-profile-manager" }).length).toBe(1);
    expect(listApprovedMailboxes).toHaveBeenCalledWith({
      actorEmail: "lead@ctin.vn",
      ticketScope: { ticketId: 1, ticketCode: "TSS-1", vendorId: 5 },
    });
  });

  it("never invokes listApprovedMailboxes when user lacks configureProfile permission", async () => {
    const listApprovedMailboxes = jest.fn();
    const profileService = { listApprovedMailboxes, save: jest.fn() };
    const unauthorizedRuntime: ITicketCommunicationUiRuntime = {
      actorEmail: "technician@ctin.vn",
      profileService: profileService as any,
      loadOverview: jest.fn().mockResolvedValue({
        state: "Available",
        vendorThreads: [],
        vendorProfiles: [],
        canOpenCustomer: true,
        canOpenVendor: false,
        canSendCustomer: true,
        canSendVendor: false,
        canReconcileMessages: false,
        canConfigureProfile: false, // Unauthorized!
        ticketScope: { ticketId: 1, ticketCode: "TSS-1" },
      }),
      loadMessages: jest.fn().mockResolvedValue([]),
      openCustomer: jest.fn(),
      openVendor: jest.fn(),
      send: jest.fn(),
      retry: jest.fn(),
      reconcile: jest.fn(),
      markRead: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(<TicketCommunicationPanel ticketId={1} runtime={unauthorizedRuntime} />);
    });

    // Switch to Vendor tab
    const pivot = renderer.root.findByType(Pivot);
    await act(async () => {
      pivot.props.onLinkClick({ props: { itemKey: "Vendor" } });
    });

    // Profile manager MUST NOT be rendered
    expect(renderer.root.findAllByProps({ "data-testid": "vendor-profile-manager" }).length).toBe(0);
    // listApprovedMailboxes MUST NEVER be called
    expect(listApprovedMailboxes).not.toHaveBeenCalled();
  });
});
