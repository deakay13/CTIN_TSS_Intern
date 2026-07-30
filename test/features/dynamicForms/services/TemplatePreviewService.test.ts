import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";

describe("TemplatePreviewService", () => {
  const service = new TemplatePreviewService();

  const sampleTemplate: IEmailTemplateVersion = {
    templateType: "Closure",
    version: 1,
    status: "Draft",
    scope: { type: "Default" },
    priority: 10,
    subject: "Đóng {{TicketNumber}}",
    body: "Minh chứng: {{ClosureEvidence}}",
  };

  it("renders whitelist variables when valid sample values are provided", () => {
    const preview = service.previewEmail(sampleTemplate, {
      TicketNumber: "TKT-1001",
      ClosureEvidence: "http://evidence.link",
    });

    expect(preview.subject).toBe("Đóng TKT-1001");
    expect(preview.body).toBe("Minh chứng: http://evidence.link");
    expect(preview.findings).toEqual([]);
  });

  it("reports missing sample values when a variable is not provided", () => {
    const preview = service.previewEmail(sampleTemplate, {
      TicketNumber: "TKT-1001",
    });

    expect(preview.findings).toContainEqual({
      code: "EMAIL_SAMPLE_VALUE_MISSING",
      severity: "warning",
      message: "Biến 'ClosureEvidence' chưa có giá trị trong dữ liệu xem trước.",
    });
  });

  it("reports an invalid variable as a blocking finding", () => {
    const invalidTemplate: IEmailTemplateVersion = {
      ...sampleTemplate,
      subject: "Đóng {{InvalidVar}}",
    };

    const preview = service.previewEmail(invalidTemplate, {
      InvalidVar: "123",
    });

    expect(preview.findings).toContainEqual(expect.objectContaining({
      severity: "blocking",
      message: expect.stringContaining("InvalidVar"),
    }));
  });

  it("reports unsafe script content as a blocking finding", () => {
    const unsafeTemplate: IEmailTemplateVersion = {
      ...sampleTemplate,
      body: "Nội dung <script>alert(1)</script>",
    };

    const preview = service.previewEmail(unsafeTemplate, {});

    expect(preview.findings).toContainEqual(expect.objectContaining({
      severity: "blocking",
      message: expect.stringContaining("không an toàn"),
    }));
  });

  it("blocks publish preview when required Email Template content is empty", () => {
    const preview = service.previewEmail({
      ...sampleTemplate,
      subject: "",
      body: "",
    }, {});

    expect(preview.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "EMAIL_SUBJECT_REQUIRED",
        severity: "blocking",
      }),
      expect.objectContaining({
        code: "EMAIL_BODY_REQUIRED",
        severity: "blocking",
      }),
    ]));
  });
});
