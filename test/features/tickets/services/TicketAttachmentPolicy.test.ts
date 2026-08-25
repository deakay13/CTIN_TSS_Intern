import {
  TICKET_ATTACHMENT_MAX_BYTES,
  validateTicketAttachment,
} from "@features/tickets/services/policies/TicketAttachmentPolicy";

describe("TicketAttachmentPolicy", () => {
  it("accepts the same valid file contract used by Worklog", () => {
    expect(validateTicketAttachment({
      name: "evidence.pdf",
      file: new ArrayBuffer(1024),
      size: 1024,
      contentType: "application/pdf",
    })).toBeUndefined();
  });

  it("rejects files larger than 10 MB", () => {
    expect(validateTicketAttachment({
      name: "evidence.pdf",
      file: new ArrayBuffer(1),
      size: TICKET_ATTACHMENT_MAX_BYTES + 1,
      contentType: "application/pdf",
    })).toBe("TooLarge");
  });

  it("rejects unsupported extension and MIME type", () => {
    expect(validateTicketAttachment({
      name: "malware.exe",
      file: new ArrayBuffer(1),
      size: 1,
      contentType: "application/octet-stream",
    })).toBe("InvalidExtension");
  });

  it("rejects a valid extension with an unsupported declared MIME type", () => {
    expect(validateTicketAttachment({
      name: "evidence.pdf",
      file: new ArrayBuffer(1),
      size: 1,
      contentType: "application/octet-stream",
    })).toBe("InvalidMimeType");
  });
});
