import type { IVendorCommunicationProfile } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { VendorProfileResolutionPolicy } from "@features/ticketCommunication/policies/VendorProfileResolutionPolicy";

const profile = (overrides: Partial<IVendorCommunicationProfile>): IVendorCommunicationProfile => ({
  id: 1,
  version: "1",
  profileKey: "GLOBAL",
  profileName: "Global",
  vendorId: 8,
  to: [{ address: "vendor@example.com", source: "Profile" }],
  cc: [],
  senderMailbox: "vendor-mailbox@ctin.vn",
  replyTo: [],
  scopeType: "Global",
  priority: 1,
  isActive: true,
  ...overrides,
});

describe("VendorProfileResolutionPolicy", () => {
  const policy = new VendorProfileResolutionPolicy();

  it("prefers exact Project scope over Global", () => {
    const result = policy.resolve([
      profile({}),
      profile({ id: 2, profileKey: "PROJECT", scopeType: "Project", scopeKey: "PRJ-01", priority: 0 }),
    ], { ticketId: 1, ticketCode: "TSS-1", projectKey: "PRJ-01" }, "2026-09-02T00:00:00.000Z");
    expect(result.state).toBe("Resolved");
    if (result.state === "Resolved") expect(result.profile.id).toBe(2);
  });

  it("requires manual selection when equal best profiles remain", () => {
    const result = policy.resolve([
      profile({ id: 2, profileKey: "A", scopeType: "Project", scopeKey: "PRJ-01", priority: 5 }),
      profile({ id: 3, profileKey: "B", scopeType: "Project", scopeKey: "PRJ-01", priority: 5 }),
    ], { ticketId: 1, ticketCode: "TSS-1", projectKey: "PRJ-01" }, "2026-09-02T00:00:00.000Z");
    expect(result.state).toBe("Ambiguous");
  });

  it("excludes inactive and expired profiles", () => {
    const result = policy.resolve([
      profile({ isActive: false }),
      profile({ id: 2, effectiveTo: "2026-01-01T00:00:00.000Z" }),
    ], { ticketId: 1, ticketCode: "TSS-1" }, "2026-09-02T00:00:00.000Z");
    expect(result.state).toBe("NotFound");
  });

  it("fails closed for invalid effective dates", () => {
    expect(policy.resolve([
      profile({ effectiveFrom: "not-a-date" }),
    ], { ticketId: 1, ticketCode: "TSS-1" }, "2026-09-02T00:00:00.000Z").state).toBe("NotFound");
    expect(policy.resolve([
      profile({}),
    ], { ticketId: 1, ticketCode: "TSS-1" }, "not-a-date").state).toBe("NotFound");
  });
});
