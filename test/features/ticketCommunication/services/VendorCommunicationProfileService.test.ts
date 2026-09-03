import { InMemoryVendorCommunicationProfileRepository } from "@features/ticketCommunication/repositories/mock/InMemoryTicketCommunicationRepositories";
import { VendorCommunicationProfileService } from "@features/ticketCommunication/services/VendorCommunicationProfileService";

describe("VendorCommunicationProfileService", () => {
  const readiness = (overrides: Partial<{ approved: boolean; listenerHealthy: boolean; sendPermissionVerified: boolean }> = {}) => ({
    listApprovedMailboxes: jest.fn().mockResolvedValue([{ address: "noc@ctin.vn", label: "NOC" }]),
    getReadiness: jest.fn().mockResolvedValue({ approved: true, listenerHealthy: true, sendPermissionVerified: true, ...overrides }),
  });

  it("normalizes profile recipients and sender after authorization", async () => {
    const service = new VendorCommunicationProfileService(
      new InMemoryVendorCommunicationProfileRepository(),
      { can: jest.fn().mockResolvedValue(true) },
      readiness(),
    );
    const saved = await service.save({
      actorEmail: "admin@ctin.vn", ticketScope: { ticketId: 1, ticketCode: "TSS-1" },
      profile: {
        profileKey: "CISCO", profileName: "Cisco", vendorId: 8,
        to: [{ address: " TAC@Vendor.Example ", source: "Profile" }], cc: [], replyTo: [],
        senderMailbox: "NOC@CTIN.VN", scopeType: "Global", priority: 1, isActive: true,
      },
    });
    expect(saved.profile.senderMailbox).toBe("noc@ctin.vn");
    expect(saved.profile.to[0].address).toBe("tac@vendor.example");
    expect(saved.readiness).toEqual({ ready: true, reasons: [] });
  });

  it("keeps a profile inactive until listener and send permission are healthy", async () => {
    const service = new VendorCommunicationProfileService(
      new InMemoryVendorCommunicationProfileRepository(),
      { can: jest.fn().mockResolvedValue(true) },
      readiness({ listenerHealthy: false, sendPermissionVerified: false }),
    );
    const result = await service.save({
      actorEmail: "admin@ctin.vn", ticketScope: { ticketId: 1, ticketCode: "TSS-1" },
      profile: {
        profileKey: "CISCO", profileName: "Cisco", vendorId: 8,
        to: [{ address: "tac@vendor.example", source: "Profile" }], cc: [], replyTo: [],
        senderMailbox: "noc@ctin.vn", scopeType: "Global", priority: 1, isActive: true,
      },
    });

    expect(result.profile.isActive).toBe(false);
    expect(result.readiness).toEqual({
      ready: false,
      reasons: ["Mailbox listener chưa khỏe.", "Quyền Send As/Send on Behalf chưa được xác minh."],
    });
  });

  it("rejects a sender mailbox outside the approved catalog", async () => {
    const service = new VendorCommunicationProfileService(
      new InMemoryVendorCommunicationProfileRepository(),
      { can: jest.fn().mockResolvedValue(true) },
      readiness({ approved: false }),
    );

    await expect(service.save({
      actorEmail: "admin@ctin.vn", ticketScope: { ticketId: 1, ticketCode: "TSS-1" },
      profile: {
        profileKey: "CISCO", profileName: "Cisco", vendorId: 8,
        to: [{ address: "tac@vendor.example", source: "Profile" }], cc: [], replyTo: [],
        senderMailbox: "unknown@ctin.vn", scopeType: "Global", priority: 1, isActive: false,
      },
    })).rejects.toMatchObject({ code: "TKT_COMM_PROFILE_NOT_FOUND" });
  });

  it("prevents equal-best active profiles in an overlapping scope window", async () => {
    const repository = new InMemoryVendorCommunicationProfileRepository();
    await repository.save({
      profileKey: "CISCO-A", profileName: "Cisco A", vendorId: 8,
      to: [{ address: "a@vendor.example", source: "Profile" }], cc: [], replyTo: [],
      senderMailbox: "noc@ctin.vn", scopeType: "Global", priority: 10, isActive: true,
    });
    const service = new VendorCommunicationProfileService(repository, { can: jest.fn().mockResolvedValue(true) }, readiness());

    const result = await service.save({
      actorEmail: "admin@ctin.vn", ticketScope: { ticketId: 1, ticketCode: "TSS-1" },
      profile: {
        profileKey: "CISCO-B", profileName: "Cisco B", vendorId: 8,
        to: [{ address: "b@vendor.example", source: "Profile" }], cc: [], replyTo: [],
        senderMailbox: "noc@ctin.vn", scopeType: "Global", priority: 10, isActive: true,
      },
    });

    expect(result.profile.isActive).toBe(false);
    expect(result.readiness.reasons).toContain("Có profile active cùng phạm vi và độ ưu tiên.");
  });
});
