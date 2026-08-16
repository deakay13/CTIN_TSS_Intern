import { normalizeWorklogLinks, validWorklogAttachments } from "@features/tickets/services/policies/TicketWorklogInputPolicy";

describe("TicketWorklogInputPolicy", () => {
  it("retains only absolute HTTP(S) links and normalizes labels", () => {
    expect(normalizeWorklogLinks([
      { url: " https://ctin.vn/runbook ", label: " Runbook " },
      { url: "javascript:alert(1)" },
      { url: "relative/path" },
    ])).toEqual([{ url: "https://ctin.vn/runbook", label: "Runbook" }]);
  });

  it("accepts only supported attachment names, types, and sizes", () => {
    const file = new ArrayBuffer(4);
    expect(validWorklogAttachments([
      { name: "evidence.pdf", file, size: 4, contentType: "application/pdf" },
      { name: "bad.exe", file, size: 4 },
      { name: "too-large.pdf", file, size: 10 * 1024 * 1024 + 1 },
      { name: "folder/file.pdf", file, size: 4 },
    ])).toEqual([{ name: "evidence.pdf", file, size: 4, contentType: "application/pdf" }]);
  });
});
