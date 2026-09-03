import { CommunicationArtifactPolicy } from "@features/ticketCommunication/policies/CommunicationArtifactPolicy";

describe("CommunicationArtifactPolicy", () => {
  const policy = new CommunicationArtifactPolicy();

  it("sanitizes path traversal and reserved characters", () => {
    expect(policy.sanitizeFileName("../../mail:reply?.pdf")).toBe("mail-reply-.pdf");
    expect(policy.buildMessagePath("TSS/01", "TH:01", "MSG?01"))
      .toBe("ticket/01/thread/TH-01/message/MSG-01");
  });

  it("rejects disallowed and oversized attachments", () => {
    expect(() => policy.assertUpload("payload.exe", 10)).toThrow();
    expect(() => policy.assertUpload("safe.pdf", 21 * 1024 * 1024)).toThrow();
    expect(() => policy.assertUpload("safe.pdf", 1024)).not.toThrow();
  });
});
