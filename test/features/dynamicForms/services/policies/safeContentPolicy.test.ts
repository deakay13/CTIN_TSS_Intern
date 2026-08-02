import {
  getUnsafeContentFindings,
  assertSafePlainText,
} from "@features/dynamicForms/services/policies/safeContentPolicy";

describe("safeContentPolicy", () => {
  it("rejects <script> tags", () => {
    const input = "Xin chào <script>alert('xss')</script>";
    const findings = getUnsafeContentFindings(input);
    expect(findings.length).toBeGreaterThan(0);
    expect(() => assertSafePlainText(input)).toThrow();
  });

  it("rejects <iframe>, <object>, and <embed> tags", () => {
    const iframeInput = "Nội dung <iframe src='http://evil.com'></iframe>";
    const objectInput = "<object data='evil.swf'></object>";
    const embedInput = "<embed src='evil.swf'>";

    expect(getUnsafeContentFindings(iframeInput).length).toBeGreaterThan(0);
    expect(getUnsafeContentFindings(objectInput).length).toBeGreaterThan(0);
    expect(getUnsafeContentFindings(embedInput).length).toBeGreaterThan(0);
  });

  it("rejects inline event handlers like onclick=", () => {
    const input = "<button onclick='doEvil()'>Click</button>";
    expect(getUnsafeContentFindings(input).length).toBeGreaterThan(0);
    expect(() => assertSafePlainText(input)).toThrow();
  });

  it("rejects javascript: URLs", () => {
    const input = "<a href='javascript:alert(1)'>Link</a>";
    expect(getUnsafeContentFindings(input).length).toBeGreaterThan(0);
    expect(() => assertSafePlainText(input)).toThrow();
  });

  it("accepts valid plain text and whitelist variable placeholders", () => {
    const plainText = "Kính gửi quý khách, sự cố của bạn đã được xử lý.";
    const withVariables = "Vé {{TicketNumber}} cho {{RequesterEmail}} đã đóng.";

    expect(getUnsafeContentFindings(plainText)).toEqual([]);
    expect(getUnsafeContentFindings(withVariables)).toEqual([]);
    expect(() => assertSafePlainText(plainText)).not.toThrow();
    expect(() => assertSafePlainText(withVariables)).not.toThrow();
  });
});
