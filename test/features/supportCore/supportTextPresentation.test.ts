import { formatSupportText } from "@features/supportCore";

describe("formatSupportText", () => {
  it("removes Outlook metadata, CSS, scripts, and comments from email HTML", () => {
    const html = [
      "<head><title>Outlook message</title></head>",
      "<style>p &#123; margin-top&#58;0; margin-bottom&#58;0; &#125;</style>",
      "<script>window.invalid = true;</script>",
      "<!-- Outlook metadata -->",
      "<p>Kính gửi bộ phận Hỗ trợ kỹ thuật,</p>",
      "<p>Không thể kết nối đến máy chủ.</p>",
    ].join("");

    expect(formatSupportText(html)).toBe(
      "Kính gửi bộ phận Hỗ trợ kỹ thuật,\nKhông thể kết nối đến máy chủ.",
    );
  });

  it("removes encoded style blocks before presenting the message", () => {
    const encoded = "&lt;style&gt;p &#123; margin-top&#58;0; &#125;&lt;/style&gt;Nội dung yêu cầu";

    expect(formatSupportText(encoded)).toBe("Nội dung yêu cầu");
  });

  it("decodes deeply nested Outlook entities", () => {
    const encoded = "Người yêu cầu&amp;amp;amp;amp;#58; tester03";

    expect(formatSupportText(encoded)).toBe("Người yêu cầu: tester03");
  });
});
