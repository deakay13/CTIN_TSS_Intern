/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { DefaultButton, MessageBar, Spinner } from "@fluentui/react";

import type {
  ITicketCommunicationTicketSnapshot,
  IVendorCommunicationProfile,
} from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { VendorCommunicationProfileManager } from "@features/ticketCommunication/components/VendorCommunicationProfileManager";
import { VendorCommunicationProfileDrawer } from "@features/ticketCommunication/components/VendorCommunicationProfileDrawer";

const mockTicketScope: ITicketCommunicationTicketSnapshot = {
  ticketId: 1,
  ticketCode: "TSS-2026-001",
  vendorId: 10,
};

const mockProfiles: readonly IVendorCommunicationProfile[] = [
  {
    id: 1,
    profileKey: "CISCO-GLOBAL",
    profileName: "Cisco Global",
    vendorId: 10,
    to: [{ address: "support@cisco.com", source: "Profile" }],
    cc: [],
    replyTo: [],
    senderMailbox: "noc@ctin.vn",
    scopeType: "Global",
    priority: 1,
    isActive: true,
    version: "v1",
  },
];

describe("VendorCommunicationProfileManager", () => {
  it("renders a Spinner and disables Thêm cấu hình and Sửa cấu hình while loading approved mailboxes", async () => {
    let resolveMailboxes!: (value: any) => void;
    const mailboxPromise = new Promise((resolve) => {
      resolveMailboxes = resolve;
    });
    const mockService = {
      listApprovedMailboxes: jest.fn().mockReturnValue(mailboxPromise),
      save: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <VendorCommunicationProfileManager
          service={mockService as any}
          actorEmail="admin@ctin.vn"
          ticketScope={mockTicketScope}
          profiles={mockProfiles}
          selectedProfileId={1}
          onReloadOverview={jest.fn()}
        />,
      );
    });

    // While loading:
    // 1. Spinner with Vietnamese label should be rendered
    const spinners = renderer.root.findAllByType(Spinner);
    expect(spinners.length).toBe(1);
    expect(spinners[0].props.label).toBe("Đang tải danh sách mailbox đã duyệt...");

    // 2. Both action buttons should be disabled
    const buttons = renderer.root.findAllByType(DefaultButton);
    const addBtn = buttons.find((b) => b.props.text === "Thêm cấu hình");
    const editBtn = buttons.find((b) => b.props.text === "Sửa cấu hình");

    expect(addBtn?.props.disabled).toBe(true);
    expect(editBtn?.props.disabled).toBe(true);

    // Resolve mailboxes
    await act(async () => {
      resolveMailboxes([{ address: "noc@ctin.vn", label: "NOC mailbox" }]);
    });

    // After loading completes:
    expect(renderer.root.findAllByType(Spinner).length).toBe(0);
    expect(addBtn?.props.disabled).toBe(false);
    expect(editBtn?.props.disabled).toBe(false);
  });

  it("calls listApprovedMailboxes on mount and exposes Thêm cấu hình / Sửa cấu hình buttons", async () => {
    const listApprovedMailboxes = jest.fn().mockResolvedValue([
      { address: "noc@ctin.vn", label: "NOC mailbox" },
    ]);
    const mockService = {
      listApprovedMailboxes,
      save: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <VendorCommunicationProfileManager
          service={mockService as any}
          actorEmail="admin@ctin.vn"
          ticketScope={mockTicketScope}
          profiles={mockProfiles}
          onReloadOverview={jest.fn()}
        />,
      );
    });

    expect(listApprovedMailboxes).toHaveBeenCalledWith({
      actorEmail: "admin@ctin.vn",
      ticketScope: mockTicketScope,
    });

    const buttons = renderer.root.findAllByType(DefaultButton);
    const addBtn = buttons.find((b) => b.props.text === "Thêm cấu hình");
    const editBtn = buttons.find((b) => b.props.text === "Sửa cấu hình");

    expect(addBtn).toBeDefined();
    expect(addBtn?.props.disabled).toBe(false);

    // Sửa cấu hình should be disabled because no selectedProfileId was passed
    expect(editBtn).toBeDefined();
    expect(editBtn?.props.disabled).toBe(true);
  });

  it("enables Sửa cấu hình when a valid selectedProfileId is provided and opens drawer with that profile", async () => {
    const mockService = {
      listApprovedMailboxes: jest.fn().mockResolvedValue([
        { address: "noc@ctin.vn", label: "NOC mailbox" },
      ]),
      save: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <VendorCommunicationProfileManager
          service={mockService as any}
          actorEmail="admin@ctin.vn"
          ticketScope={mockTicketScope}
          profiles={mockProfiles}
          selectedProfileId={1}
          onReloadOverview={jest.fn()}
        />,
      );
    });

    const buttons = renderer.root.findAllByType(DefaultButton);
    const editBtn = buttons.find((b) => b.props.text === "Sửa cấu hình");
    expect(editBtn?.props.disabled).toBe(false);

    // Click Sửa cấu hình
    act(() => {
      editBtn?.props.onClick();
    });

    const drawer = renderer.root.findByType(VendorCommunicationProfileDrawer);
    expect(drawer.props.open).toBe(true);
    expect(drawer.props.profile).toEqual(mockProfiles[0]);
  });

  it("opens empty drawer when Thêm cấu hình is clicked", async () => {
    const mockService = {
      listApprovedMailboxes: jest.fn().mockResolvedValue([
        { address: "noc@ctin.vn", label: "NOC mailbox" },
      ]),
      save: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <VendorCommunicationProfileManager
          service={mockService as any}
          actorEmail="admin@ctin.vn"
          ticketScope={mockTicketScope}
          profiles={mockProfiles}
          selectedProfileId={1}
          onReloadOverview={jest.fn()}
        />,
      );
    });

    const addBtn = renderer.root.findAllByType(DefaultButton).find((b) => b.props.text === "Thêm cấu hình");
    act(() => {
      addBtn?.props.onClick();
    });

    const drawer = renderer.root.findByType(VendorCommunicationProfileDrawer);
    expect(drawer.props.open).toBe(true);
    expect(drawer.props.profile).toBeUndefined();
  });

  it("displays honest warning when no mailboxes are approved", async () => {
    const mockService = {
      listApprovedMailboxes: jest.fn().mockResolvedValue([]),
      save: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <VendorCommunicationProfileManager
          service={mockService as any}
          actorEmail="admin@ctin.vn"
          ticketScope={mockTicketScope}
          profiles={mockProfiles}
          onReloadOverview={jest.fn()}
        />,
      );
    });

    expect(renderer.root.findAllByType(MessageBar).some((bar) =>
      bar.props.children === "Chưa có mailbox nào được phê duyệt cho cấu hình email hãng."
    )).toBe(true);
  });

  it("saves profile, reloads overview, and closes drawer on successful save", async () => {
    const onReloadOverview = jest.fn().mockResolvedValue(undefined);
    const onProfileSaved = jest.fn();
    const mockService = {
      listApprovedMailboxes: jest.fn().mockResolvedValue([
        { address: "noc@ctin.vn", label: "NOC mailbox" },
      ]),
      save: jest.fn().mockResolvedValue({
        profile: { id: 99, version: "v1" },
        readiness: { ready: true, reasons: [] },
      }),
    };

    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <VendorCommunicationProfileManager
          service={mockService as any}
          actorEmail="admin@ctin.vn"
          ticketScope={mockTicketScope}
          profiles={mockProfiles}
          onReloadOverview={onReloadOverview}
          onProfileSaved={onProfileSaved}
        />,
      );
    });

    // Open create drawer
    const addBtn = renderer.root.findAllByType(DefaultButton).find((b) => b.props.text === "Thêm cấu hình");
    act(() => {
      addBtn?.props.onClick();
    });

    const drawer = renderer.root.findByType(VendorCommunicationProfileDrawer);
    expect(drawer.props.open).toBe(true);

    // Call onSave on the drawer
    await act(async () => {
      await drawer.props.onSave({
        profileKey: "NEW-KEY",
        profileName: "New Profile",
        vendorId: 10,
        to: [{ address: "to@vendor.com", source: "Profile" }],
        cc: [],
        replyTo: [],
        senderMailbox: "noc@ctin.vn",
        scopeType: "Global",
        priority: 1,
        isActive: true,
      });
    });

    expect(mockService.save).toHaveBeenCalled();
    expect(onReloadOverview).toHaveBeenCalled();
    expect(onProfileSaved).toHaveBeenCalledWith(99);

    // Drawer should be closed
    const updatedDrawer = renderer.root.findByType(VendorCommunicationProfileDrawer);
    expect(updatedDrawer.props.open).toBe(false);
  });
});
