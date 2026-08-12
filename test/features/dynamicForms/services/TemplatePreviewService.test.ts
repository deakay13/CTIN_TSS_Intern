import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";

describe("TemplatePreviewService", () => {
  const service = new TemplatePreviewService();

  const sampleTemplate: IEmailTemplate = {
    name: "Thông báo đóng yêu cầu",
    templateType: "Closure",
    status: "Draft",
    scope: { type: "Default" },
    priority: 10,
    subject: "Đóng {{TicketNumber}}",
    body: "Giải pháp: {{Resolution}}",
  };

  it("renders whitelist variables when valid sample values are provided", () => {
    const preview = service.previewEmail(sampleTemplate, {
      TicketNumber: "TKT-1001",
      Resolution: "Đã khắc phục",
    });

    expect(preview.subject).toBe("Đóng TKT-1001");
    expect(preview.body).toBe("Giải pháp: Đã khắc phục");
    expect(preview.findings).toEqual([]);
  });

  it("reports missing sample values when a variable is not provided", () => {
    const preview = service.previewEmail(sampleTemplate, {
      TicketNumber: "TKT-1001",
    });

    expect(preview.findings).toContainEqual({
      code: "EMAIL_SAMPLE_VALUE_MISSING",
      severity: "warning",
      message: "Biến 'Resolution' chưa có giá trị trong dữ liệu xem trước.",
    });
  });

  it("reports an invalid variable as a blocking finding", () => {
    const invalidTemplate: IEmailTemplate = {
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

  it("rejects the retired ResolutionSummary variable", () => {
    const preview = service.previewEmail({ ...sampleTemplate, body: "{{ResolutionSummary}}" }, {
      ResolutionSummary: "legacy",
    });

    expect(preview.findings).toContainEqual(expect.objectContaining({
      code: "EMAIL_VARIABLE_NOT_ALLOWED",
      severity: "blocking",
    }));
  });

  it("reports unsafe script content as a blocking finding", () => {
    const unsafeTemplate: IEmailTemplate = {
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
