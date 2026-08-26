import {
  plainTextEmailBodyToHtml,
  PlainTextPowerAutomateEmailSender,
} from "@features/supportRuntime/modules/PlainTextPowerAutomateEmailSender";
import type { IEmailNotificationPayload } from "@core/services";

describe("plain text Power Automate email sender", () => {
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
      attachments: [{ fileName: "test.txt", fileContent: "dGVzdA==" }],
    };

    await expect(sender.sendEmail(payload)).resolves.toBe(true);

    expect(payload.emailContent).toBe("Dòng 1\nDòng 2");
    expect(sendEmail).toHaveBeenCalledWith({
      ...payload,
      emailContent: "Dòng 1<br/>Dòng 2",
    });
  });
});

