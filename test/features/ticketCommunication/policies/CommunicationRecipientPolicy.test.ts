import { CommunicationRecipientPolicy } from "@features/ticketCommunication/policies/CommunicationRecipientPolicy";

describe("CommunicationRecipientPolicy", () => {
  const policy = new CommunicationRecipientPolicy();

  it("normalizes, deduplicates and removes To addresses from CC", () => {
    const result = policy.evaluate({
      audience: "Customer",
      inputTo: [" Customer@Example.com ", "customer@example.com"],
      inputCc: ["customer@example.com", "other@example.com"],
      customerDomains: ["example.com"],
      source: "Manual",
    });
    expect(result.to.map((item) => item.address)).toEqual(["customer@example.com"]);
    expect(result.cc.map((item) => item.address)).toEqual(["other@example.com"]);
    expect(result.warnings).toEqual([]);
  });

  it("blocks Vendor recipients in a Customer thread", () => {
    expect(() => policy.evaluate({
      audience: "Customer",
      inputTo: ["support@vendor.example"],
      inputCc: [],
      vendorAddresses: ["support@vendor.example"],
      source: "Manual",
    })).toThrow("Không được trộn người nhận hãng");
  });

  it("blocks requester recipients in a Vendor thread", () => {
    expect(() => policy.evaluate({
      audience: "Vendor",
      inputTo: ["requester@example.com"],
      inputCc: [],
      requesterEmail: "requester@example.com",
      source: "Profile",
    })).toThrow("Không được trộn người nhận khách hàng");
  });
});
