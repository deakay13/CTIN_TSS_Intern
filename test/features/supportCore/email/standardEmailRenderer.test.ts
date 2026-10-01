/** @jest-environment jsdom */
import {
  escapeEmailHtml,
  isValidEmailCtaUrl,
  isStandardEmailHtml,
  renderStandardEmailHtml,
} from "@features/supportCore/email/standardEmailRenderer";
import type { IStandardEmailModel } from "@features/supportCore/email/standardEmailModel";

describe("standardEmailRenderer", () => {
  describe("escapeEmailHtml", () => {
    it("escapes all HTML special characters", () => {
      const input = '<script>alert("XSS" & \'test\')</script>';
      const expected =
        "&lt;script&gt;alert(&quot;XSS&quot; &amp; &#39;test&#39;)&lt;/script&gt;";
      expect(escapeEmailHtml(input)).toBe(expected);
    });

    it("handles null, undefined and numbers safely", () => {
      expect(escapeEmailHtml(null)).toBe("");
      expect(escapeEmailHtml(undefined)).toBe("");
      expect(escapeEmailHtml(12345)).toBe("12345");
      expect(escapeEmailHtml("")).toBe("");
    });
  });

  describe("isValidEmailCtaUrl", () => {
    it("accepts valid https and http URLs", () => {
      expect(isValidEmailCtaUrl("https://ctinhn.sharepoint.com/sites/TestSite")).toBe(true);
      expect(isValidEmailCtaUrl("http://localhost:3000/tickets/123")).toBe(true);
      expect(isValidEmailCtaUrl("https://ctin.vn?param=1&other=2")).toBe(true);
    });

    it("rejects malicious or invalid URLs", () => {
      expect(isValidEmailCtaUrl("javascript:alert(document.cookie)")).toBe(false);
      expect(isValidEmailCtaUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isValidEmailCtaUrl("vbscript:msgbox(1)")).toBe(false);
      expect(isValidEmailCtaUrl("")).toBe(false);
      expect(isValidEmailCtaUrl("   ")).toBe(false);
      expect(isValidEmailCtaUrl(null)).toBe(false);
      expect(isValidEmailCtaUrl(undefined)).toBe(false);
    });
  });

  describe("isStandardEmailHtml", () => {
    it("detects standard HTML email content", () => {
      const standardHtml = renderStandardEmailHtml({
        title: "Test Title",
      });
      expect(isStandardEmailHtml(standardHtml)).toBe(true);
      expect(isStandardEmailHtml("<!DOCTYPE html><html><body>Test</body></html>")).toBe(true);
      expect(isStandardEmailHtml("Just plain text with no html")).toBe(false);
      expect(isStandardEmailHtml("Line 1<br/>Line 2")).toBe(false);
    });
  });

  describe("renderStandardEmailHtml", () => {
    it("separates the request description from the notification and signature without duplication", () => {
      const description = "Kính gửi bộ phận hỗ trợ,\nLỗi kết nối <máy chủ> & mạng.\nTrân trọng.";
      const html = renderStandardEmailHtml({
        title: "Phân công phiếu",
        contentText: `Phiếu đã được phân bổ.\nMô tả: ${description}\n\nVui lòng truy cập TSS.\nTrân trọng,\nHệ thống TSS`,
        contentHighlight: { label: "Nội dung yêu cầu", text: description },
      });
      const document = new DOMParser().parseFromString(html, "text/html");
      const panel = document.querySelector(".tss-request-description");
      expect(panel?.textContent).toContain("Nội dung yêu cầu");
      expect(panel?.textContent).toContain("Lỗi kết nối <máy chủ> & mạng.");
      expect(panel?.textContent).not.toContain("Vui lòng truy cập TSS.");
      expect(document.body.textContent?.match(/Lỗi kết nối/g)).toHaveLength(1);
      expect(document.body.textContent).not.toContain("Mô tả:");
      expect(html).toContain("&lt;máy chủ&gt; &amp; mạng.");
      expect(html.indexOf("Phiếu đã được phân bổ.")).toBeLessThan(html.indexOf('class="tss-request-description"'));
      expect(html.indexOf('class="tss-request-description"')).toBeLessThan(html.indexOf("Vui lòng truy cập TSS."));
    });

    it("renders complete email layout with header, greeting, intro, details, CTA, and footer", () => {
      const model: IStandardEmailModel = {
        brandName: "CTIN - TSS",
        headerTitle: "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
        title: "THÔNG BÁO PHÂN CÔNG PHIẾU HỖ TRỢ",
        greeting: "Kính gửi Anh/Chị Nguyễn Văn Minh,",
        intro: "Phiếu yêu cầu hỗ trợ kỹ thuật #TSS-2026-001 đã được phân công xử lý.",
        details: [
          { label: "Mã phiếu", value: "TSS-2026-001" },
          { label: "Tiêu đề", value: "Sự cố kết nối VPN phòng Kỹ thuật" },
          { label: "Trạng thái", value: "Assigned" },
          { label: "Mức độ ưu tiên", value: "Nghiêm trọng" },
          { label: "Kỹ sư xử lý", value: "Nguyễn Văn Minh (minhnv@ctin.vn)" },
        ],
        contentText: "Vui lòng liên hệ người yêu cầu trong vòng 15 phút.\nTrân trọng.",
        cta: {
          label: "Xem chi tiết phiếu",
          url: "https://ctinhn.sharepoint.com/sites/TestSite?ticketId=101",
        },
        footerNote: "Email tự động từ hệ thống CTIN-TSS.",
      };

      const html = renderStandardEmailHtml(model);

      // Header verification (blue color, centered title)
      expect(html).toContain("#0078d4");
      expect(html).toContain("THÔNG BÁO PHÂN CÔNG PHIẾU HỖ TRỢ");
      expect(html).toContain("HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS");

      // Greeting and intro verification
      expect(html).toContain("Kính gửi Anh/Chị Nguyễn Văn Minh,");
      expect(html).toContain("Phiếu yêu cầu hỗ trợ kỹ thuật #TSS-2026-001 đã được phân công xử lý.");

      // Details table verification (label & value column)
      expect(html).toContain("Mã phiếu");
      expect(html).toContain("TSS-2026-001");
      expect(html).toContain("Sự cố kết nối VPN phòng Kỹ thuật");
      expect(html).toContain("Nguyễn Văn Minh (minhnv@ctin.vn)");
      expect(html).toContain("#f3f2f1"); // Label column background

      // Content text paragraphs verification
      expect(html).toContain("Vui lòng liên hệ người yêu cầu trong vòng 15 phút.");
      expect(html).toContain("Trân trọng.");

      // CTA button verification
      expect(html).toContain("Xem chi tiết phiếu");
      expect(html).toContain("https://ctinhn.sharepoint.com/sites/TestSite?ticketId=101");

      // Footer verification
      expect(html).toContain("Email tự động từ hệ thống CTIN-TSS.");
      expect(html).toContain("CTIN - TSS");
      expect(html).toContain("#f3f2f1"); // Footer background
      expect(html).toContain("#605e5c"); // Footer text color
    });

    it("escapes dynamic inputs in all sections to prevent XSS", () => {
      const maliciousModel: IStandardEmailModel = {
        title: '<script>alert("title")</script>',
        headerTitle: '<img src=x onerror=alert("header")>',
        greeting: 'Hello <b onmouseover="alert(\'greeting\')">User</b>',
        intro: 'Intro with <iframe src="evil.com"></iframe>',
        details: [
          {
            label: '<span class="label">Tag</span>',
            value: '<a href="javascript:alert(1)">Click</a>',
          },
        ],
        contentText: 'Paragraph <script>alert("content")</script>',
        cta: {
          label: 'Button <script>alert("btn")</script>',
          url: "https://example.com/safe?param=<script>",
        },
        footerNote: 'Footer <script>alert("footer")</script>',
      };

      const html = renderStandardEmailHtml(maliciousModel);

      // Verify no raw unescaped script, iframe, or event handlers exist as HTML tags
      expect(html).not.toMatch(/<script\b/i);
      expect(html).not.toMatch(/<iframe\b/i);
      expect(html).not.toMatch(/<[a-z0-9]+[^>]*\s+on[a-z]+\s*=/i);
      expect(html).not.toMatch(/<a\b[^>]*href=["']javascript:/i);

      // Verify properly escaped entities
      expect(html).toContain("&lt;script&gt;alert(&quot;title&quot;)&lt;/script&gt;");
      expect(html).toContain("&lt;img src=x onerror=alert(&quot;header&quot;)&gt;");
      expect(html).toContain("&lt;iframe src=&quot;evil.com&quot;&gt;&lt;/iframe&gt;");
      expect(html).toContain("&lt;a href=&quot;javascript:alert(1)&quot;&gt;Click&lt;/a&gt;");
    });

    it("suppresses CTA button when URL is invalid or uses javascript protocol", () => {
      const modelWithMaliciousCta: IStandardEmailModel = {
        title: "Test Alert",
        cta: {
          label: "Hacker Button",
          url: "javascript:alert(document.cookie)",
        },
      };

      const html = renderStandardEmailHtml(modelWithMaliciousCta);
      expect(html).not.toContain("Hacker Button");
      expect(html).not.toContain("javascript:");
    });

    it("renders cleanly without throwing when optional fields are omitted or empty", () => {
      const minimalModel: IStandardEmailModel = {
        title: "Tiêu đề tối thiểu",
      };

      const html = renderStandardEmailHtml(minimalModel);
      expect(html).toContain("Tiêu đề tối thiểu");
      expect(html).toContain("#0078d4");
      expect(html).not.toContain("undefined");
      expect(html).not.toContain("null");
      expect(html).toContain("Đây là email thông báo tự động");
    });

    it("embeds Outlook conditional comments and responsive mobile CSS", () => {
      const model: IStandardEmailModel = {
        title: "Responsive Test",
      };

      const html = renderStandardEmailHtml(model);

      // Outlook MSO conditional comments for 600px width fixed layout
      expect(html).toContain("<!--[if (gte mso 9)|(IE)]>");
      expect(html).toContain('width="600"');
      expect(html).toContain("<![endif]-->");

      // Mobile media query styles
      expect(html).toContain("@media only screen and (max-width: 600px)");
      expect(html).toContain(".tss-email-container");
      expect(html).toContain(".tss-table-row");
      expect(html).toContain("max-width: 600px;");
    });

    it("handles multi-line text in detail row values by replacing with line breaks", () => {
      const model: IStandardEmailModel = {
        title: "Multi-line Details",
        details: [
          { label: "Ghi chú", value: "Dòng 1\nDòng 2\r\nDòng 3" },
        ],
      };

      const html = renderStandardEmailHtml(model);
      expect(html).toContain("Dòng 1<br/>Dòng 2<br/>Dòng 3");
    });
  });
});
