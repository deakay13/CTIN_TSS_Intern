import { mapEmailTemplateItem } from
  "@features/dynamicForms/repositories/mappers/emailTemplateMapper";
import { mapFormFieldItem } from
  "@features/dynamicForms/repositories/mappers/formFieldMapper";
import { mapFormResponseItem } from
  "@features/dynamicForms/repositories/mappers/formResponseMapper";
import { mapFormTemplateItem, parseMajorRevisionLabel } from
  "@features/dynamicForms/repositories/mappers/formTemplateMapper";
import { serializeEmailTemplate } from
  "@features/dynamicForms/repositories/serializers/emailTemplateSerializer";
import { serializeFormField } from
  "@features/dynamicForms/repositories/serializers/formFieldSerializer";
import { serializeFormResponse } from
  "@features/dynamicForms/repositories/serializers/formResponseSerializer";
import { serializeFormTemplate } from
  "@features/dynamicForms/repositories/serializers/formTemplateSerializer";

describe("FRM SharePoint mapping", () => {
  it.each([["1.0", 1], ["6.0", 6], ["12.0", 12]])(
    "parses major revision %s",
    (label, expected) => expect(parseMajorRevisionLabel(label as string)).toBe(expected),
  );
  it("keeps the SharePoint revision separate from the business release", () => {
    const template = mapFormTemplateItem({
      Id: 6,
      Title: "Đóng yêu cầu",
      TemplateCode: "CLOSE-DEFAULT",
      OData__UIVersionString: "6.0",
      Action: "Close",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: "Draft",
      EffectiveFrom: null,
      EffectiveTo: "2026-08-01T00:00:00Z",
    });

    expect(template).toMatchObject({
      templateCode: "CLOSE-DEFAULT",
      version: 0,
      revisionLabel: "6.0",
      effectiveFrom: undefined,
      effectiveTo: "2026-08-01T00:00:00.000Z",
    });
    expect(serializeFormTemplate(template)).toMatchObject({
      EffectiveFrom: null,
      EffectiveTo: "2026-08-01T00:00:00.000Z",
    });
    expect(serializeFormTemplate(template)).not.toHaveProperty("VersionForm");
    expect(serializeFormTemplate(template)).not.toHaveProperty("TemplateCodeVersionKey");
  });

  it.each(["1.1", "6.2", "draft"])("rejects non-major revision label %s", (label) => {
    expect(() => mapFormTemplateItem({
      Id: 6,
      Title: "Đóng yêu cầu",
      TemplateCode: "CLOSE-DEFAULT",
      OData__UIVersionString: label,
      Action: "Close",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: "Draft",
      EffectiveFrom: null,
      EffectiveTo: null,
    })).toThrow("không phải phiên bản chính hợp lệ");
  });

  it("maps SharePoint Ack to the domain Acknowledgement type", () => {
    const email = mapEmailTemplateItem({
      Id: 21,
      TemplateEmailName: "  Xác nhận dự án  ",
      TemplateType: "Ack",
      ScopeType: "Project",
      ScopeValueKey: "PRJ-01",
      Priority: 10,
      Status: "Published",
      Subject: "Đã nhận {{TicketNumber}}",
      Body: "Nội dung {{Summary}}",
    });

    expect(email).toMatchObject({
      id: 21,
      name: "Xác nhận dự án",
      templateType: "Acknowledgement",
    });
    expect(serializeEmailTemplate(email)).toMatchObject({
      TemplateEmailName: "Xác nhận dự án",
      TemplateType: "Ack",
    });
    expect(serializeEmailTemplate(email)).not.toHaveProperty("Id");
    expect(serializeEmailTemplate(email)).not.toHaveProperty("VersionEmail");
    expect(serializeEmailTemplate(email)).not.toHaveProperty(
      "EmailTemplateVersionKey",
    );
  });

  it("unwraps the SharePoint Rich Text wrapper around an email body", () => {
    const email = mapEmailTemplateItem({
      Id: 22,
      TemplateEmailName: "Xác nhận mặc định",
      TemplateType: "Ack",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: "Draft",
      Subject: "Xác nhận {{TicketNumber}}",
      Body: '<div class="ExternalClassF8BBED0562734B7EB488CEB79C3D6C3B">Email kiểm thử FRM&#58; &#123;&#123;Summary&#125;&#125;</div>',
    });

    expect(email.body).toBe("Email kiểm thử FRM: {{Summary}}");
  });

  it.each([
    "Người yêu cầu&#58; {{RequesterName}}",
    '<div class="ExternalClass">Người yêu cầu&amp;#58; {{RequesterName}}</div>',
  ])("decodes SharePoint entities in an email body: %s", (body) => {
    const email = mapEmailTemplateItem({
      Id: 23,
      TemplateEmailName: "Phân công xử lý",
      TemplateType: "Progress",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: "Published",
      Subject: "Phân công {{TicketNumber}}",
      Body: body,
    });

    expect(email.body).toBe("Người yêu cầu: {{RequesterName}}");
  });

  it.each([
    [{ Id: undefined, TemplateEmailName: "Tên mẫu" }, "Id"],
    [{ Id: "21", TemplateEmailName: "Tên mẫu" }, "Id"],
    [{ Id: 21, TemplateEmailName: undefined }, "TemplateEmailName"],
    [{ Id: 21, TemplateEmailName: "   " }, "TemplateEmailName"],
  ])("rejects invalid Email item fields %#", (changes, field) => {
    expect(() => mapEmailTemplateItem({
      Id: 21,
      TemplateEmailName: "Tên mẫu",
      TemplateType: "Ack",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: "Draft",
      Subject: "Xác nhận {{TicketNumber}}",
      Body: "{{Summary}}",
      ...changes,
    })).toThrow(field);
  });

  it("stores extended field options in OptionsJson", () => {
    const payload = serializeFormField({
      fieldCode: "RootCause",
      label: "Nguyên nhân",
      type: "MultipleLines",
      required: true,
      displayOrder: 1,
      helpText: "Mô tả nguyên nhân",
      validation: { minLength: 5 },
    }, 20);
    expect(payload.TemplateIdId).toBe(20);
    expect(mapFormFieldItem(payload)).toMatchObject({
      fieldCode: "RootCause",
      helpText: "Mô tả nguyên nhân",
      validation: { minLength: 5 },
    });
  });

  it("maps OptionsJson returned through the SharePoint Rich Text wrapper", () => {
    expect(mapFormFieldItem({
      FieldCode: "Field1",
      FieldLabel: "Trường 1",
      FieldType: "SingleLine",
      IsRequired: false,
      DisplayOrder: 1,
      OptionsJson: '<div class="ExternalClass1B0D77399C43488F8491331E88073B14">&#123;&#125;</div>',
    })).toMatchObject({
      fieldCode: "Field1",
      label: "Trường 1",
      type: "SingleLine",
    });
  });

  it("pins Form Response to TemplateCode and Version", () => {
    const payload = serializeFormResponse({
      id: "local",
      ticketId: 9,
      templateCode: "CLOSE-DEFAULT",
      version: 1,
      templateSnapshot: {
        templateCode: "CLOSE-DEFAULT",
        version: 1,
        revisionLabel: "1.0",
        action: "Close",
        fields: [],
      },
      answers: { RootCause: "Network" },
      responseSummary: "Nguyên nhân: Network",
      submittedAt: "2026-07-30T00:00:00Z",
    });
    const response = mapFormResponseItem({
      Id: 41,
      Created: "2026-07-30T00:00:00Z",
      TicketId: 9,
      ...payload,
    });
    expect(response).toMatchObject({
      id: "41",
      templateCode: "CLOSE-DEFAULT",
      version: 1,
      answers: { RootCause: "Network" },
    });
  });

  it("unwraps Rich Text ResponseJson and ResponseSummary returned by SharePoint", () => {
    const response = mapFormResponseItem({
      Id: 42,
      Created: "2026-07-30T00:00:00Z",
      TicketIdId: 9,
      TemplateCodeVersion: "DEMO-RESOLVE-SEV_1",
      ResponseJson: '<div class="ExternalClass1B0D77399C43488F8491331E88073B14">&#123;&quot;schemaVersion&quot;&#58;2&#44;&quot;template&quot;&#58;&#123;&quot;templateCode&quot;&#58;&quot;DEMO-RESOLVE-SEV&quot;&#44;&quot;version&quot;&#58;1&#44;&quot;revisionLabel&quot;&#58;&quot;1.0&quot;&#44;&quot;action&quot;&#58;&quot;Resolve&quot;&#44;&quot;fields&quot;&#58;&#91;&#93;&#125;&#44;&quot;answers&quot;&#58;&#123;&quot;RootCauseCode&quot;&#58;&#91;&quot;HARDWARE_FAILURE&quot;&#44;&quot;CONFIGURATION_ERROR&quot;&#93;&#125;&#125;</div>',
      ResponseSummary: '<div class="ExternalClass1B0D77399C43488F8491331E88073B14">Mã nguyên nhân&#58; HARDWARE_FAILURE</div>',
    });

    expect(response).toMatchObject({
      id: "42",
      ticketId: 9,
      templateCode: "DEMO-RESOLVE-SEV",
      version: 1,
      answers: {
        RootCauseCode: ["HARDWARE_FAILURE", "CONFIGURATION_ERROR"],
      },
      responseSummary: "Mã nguyên nhân: HARDWARE_FAILURE",
    });
  });

  it("rejects invalid JSON instead of silently returning empty values", () => {
    expect(() => mapFormFieldItem({
      FieldCode: "Cause",
      FieldLabel: "Cause",
      FieldType: "MultipleLines",
      IsRequired: false,
      DisplayOrder: 1,
      OptionsJson: "{broken",
    })).toThrow("JSON hợp lệ");
  });

  it("rejects a response whose snapshot has a different business release", () => {
    expect(() => serializeFormResponse({
      id: "local",
      ticketId: 9,
      templateCode: "CLOSE-DEFAULT",
      version: 1,
      templateSnapshot: {
        templateCode: "CLOSE-DEFAULT",
        version: 2,
        revisionLabel: "6.0",
        action: "Close",
        fields: [],
      },
      answers: {},
      responseSummary: "",
      submittedAt: "2026-07-30T00:00:00Z",
    })).toThrow("không khớp response");
  });

  it("rejects legacy response payloads without schemaVersion 2", () => {
    expect(() => mapFormResponseItem({
      Id: 43,
      Created: "2026-07-30T00:00:00Z",
      TicketIdId: 9,
      TemplateCodeVersion: "TMP01_1",
      ResponseJson: JSON.stringify({ Field1: "legacy" }),
      ResponseSummary: "legacy",
    })).toThrow("schemaVersion 2");
  });
});
