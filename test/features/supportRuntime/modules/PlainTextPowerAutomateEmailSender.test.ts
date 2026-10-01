import {
  plainTextEmailBodyToHtml,
  PlainTextPowerAutomateEmailSender,
} from "@features/supportRuntime/modules/PlainTextPowerAutomateEmailSender";
import { ENV_TEAMS_APP_ID_TSS, ENV_WEBPART_ID } from "@config/EnvConfig";
import type { IEmailNotificationPayload } from "@core/services";

describe("plain text Power Automate email sender", () => {
  const ticketDeepLinkBase = `https://teams.microsoft.com/l/entity/${ENV_TEAMS_APP_ID_TSS}/${ENV_WEBPART_ID}?context=`;

  it("normalizes line endings and preserves blank lines", () => {
    expect(plainTextEmailBodyToHtml("Dòng 1\r\nDòng 2\rDòng 3\n\nDòng 5"))
      .toBe("Dòng 1<br/>Dòng 2<br/>Dòng 3<br/><br/>Dòng 5");
  });

  it("escapes markup and special characters before creating HTML", () => {
    expect(plainTextEmailBodyToHtml("<script>alert(\"x\" & 'y')</script>"))
      .toBe("&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;");
  });

  it("forwards the payload without mutating it", async () => {
    const sendEmail = jest.fn().mockResolvedValue(true);
    const sender = new PlainTextPowerAutomateEmailSender({ sendEmail });
    const payload: IEmailNotificationPayload = {
      receiver: { email: "tester02@ctin.vn", name: "Tester 02" },
      cc: [{ email: "copy@ctin.vn", name: "Copy" }],
      subject: "Kiểm thử format",
      emailContent: "Dòng 1\nDòng 2",
      ticketId: 84,
      ticketCode: "TKT-0084",
      attachments: [{ fileName: "test.txt", fileContent: "dGVzdA==" }],
    };

    await expect(sender.sendEmail(payload)).resolves.toBe(true);

    expect(payload.emailContent).toBe("Dòng 1\nDòng 2");
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
      ...payload,
      emailContent: expect.stringContaining("tss-standard-email"),
    }));
    const forwarded = sendEmail.mock.calls[0][0];
    expect(forwarded.emailContent).toContain("Kính gửi Tester 02,");
    expect(forwarded.emailContent).toContain("TKT-0084");
    expect(forwarded.emailContent).toContain("Dòng 1");
    expect(forwarded.emailContent).toContain("Dòng 2");
    expect(forwarded.emailContent).toContain(ticketDeepLinkBase);
    expect(forwarded.emailContent).toContain("ticketDetail%3A84");
    expect(forwarded.emailContent).not.toContain("?ticketId=");
  });

  it("can omit the generated recipient greeting", async () => {
    const sendEmail = jest.fn().mockResolvedValue(true);
    const sender = new PlainTextPowerAutomateEmailSender(
      { sendEmail },
      { includeGreeting: false },
    );
    const payload: IEmailNotificationPayload = {
      receiver: { email: "tester02@ctin.vn", name: "Tester 02" },
      subject: "Xác nhận tiếp nhận",
      emailContent: "Dear anh Tester 02,",
    };

    await expect(sender.sendEmail(payload)).resolves.toBe(true);

    const forwarded = sendEmail.mock.calls[0][0];
    expect(forwarded.emailContent).not.toContain("Kính gửi Tester 02,");
    expect(forwarded.emailContent).toContain("Dear anh Tester 02,");
  });

  it.each([undefined, 84])("can omit the generated portal CTA (ticket %s)", async (ticketId) => {
    const sendEmail = jest.fn().mockResolvedValue(true);
    const sender = new PlainTextPowerAutomateEmailSender(
      { sendEmail },
      { includePortalCta: false },
    );

    await sender.sendEmail({
      receiver: { email: "customer@example.com", name: "Khách hàng" },
      subject: "Xác nhận tiếp nhận",
      emailContent: "CTIN đã nhận thông tin.",
      ticketId,
    });

    const html = sendEmail.mock.calls[0][0].emailContent;
    expect(html).toContain("CTIN đã nhận thông tin.");
    expect(html).not.toContain("Mở cổng hỗ trợ TSS");
    expect(html).not.toContain("Xem chi tiết phiếu");
    expect(html).not.toContain("teams.microsoft.com");
    expect(html).not.toContain('class="tss-cta-wrapper"');
  });

  it("keeps the portal CTA by default for notifications without a ticket", async () => {
    const sendEmail = jest.fn().mockResolvedValue(true);
    const sender = new PlainTextPowerAutomateEmailSender({ sendEmail });

    await sender.sendEmail({
      receiver: { email: "agent@ctin.vn", name: "Kỹ sư" },
      subject: "Thông báo nội bộ",
      emailContent: "Có yêu cầu mới.",
    });

    const html = sendEmail.mock.calls[0][0].emailContent;
    expect(html).toContain("Mở cổng hỗ trợ TSS");
    expect(html).toContain(ticketDeepLinkBase);
  });

  it("passes through standard HTML email content without double-escaping", async () => {
    const sendEmail = jest.fn().mockResolvedValue(true);
    const sender = new PlainTextPowerAutomateEmailSender({ sendEmail });
    const standardHtml = '<!DOCTYPE html><html class="tss-standard-email"><body><table bgcolor="#0078d4"><tr><td>Title</td></tr></table></body></html>';
    const payload: IEmailNotificationPayload = {
      receiver: { email: "tester02@ctin.vn", name: "Tester 02" },
      subject: "Standard HTML Email",
      emailContent: standardHtml,
    };

    await expect(sender.sendEmail(payload)).resolves.toBe(true);
    expect(sendEmail).toHaveBeenCalledWith({
      ...payload,
      emailContent: standardHtml,
    });
  });

  it("renders the assignment description highlight inside the standard email envelope", async () => {
    const sendEmail = jest.fn().mockResolvedValue(true);
    const sender = new PlainTextPowerAutomateEmailSender({ sendEmail });
    await sender.sendEmail({
      receiver: { email: "agent@ctin.vn", name: "Nhân sự" },
      subject: "Phân công phiếu",
      emailContent: "Thông báo phân công.\nMô tả: Lỗi mạng\n\nTrân trọng,\nHệ thống TSS",
      contentHighlight: { label: "Nội dung yêu cầu", text: "Lỗi mạng" },
      ticketId: 84,
    });
    const html = sendEmail.mock.calls[0][0].emailContent;
    expect(html).toContain('class="tss-request-description"');
    expect(html).toContain("Nội dung yêu cầu");
    expect(html.match(/Lỗi mạng/g)).toHaveLength(1);
    expect(html).toContain("Xem chi tiết phiếu");
  });
});


