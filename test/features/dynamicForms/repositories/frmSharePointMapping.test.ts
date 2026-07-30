import { mapEmailTemplateItem } from
  "@features/dynamicForms/repositories/mappers/emailTemplateMapper";
import { mapFormFieldItem } from
  "@features/dynamicForms/repositories/mappers/formFieldMapper";
import { mapFormResponseItem } from
  "@features/dynamicForms/repositories/mappers/formResponseMapper";
import { mapFormTemplateItem } from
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
  it("maps VersionForm and optional Effective period", () => {
    const template = mapFormTemplateItem({
      Title: "Đóng yêu cầu",
      TemplateCode: "CLOSE-DEFAULT",
      VersionForm: 1,
      TemplateCodeVersionKey: "CLOSE-DEFAULT_1",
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
      version: 1,
      effectiveFrom: undefined,
      effectiveTo: "2026-08-01T00:00:00.000Z",
    });
    expect(serializeFormTemplate(template)).toMatchObject({
      VersionForm: 1,
      TemplateCodeVersionKey: "CLOSE-DEFAULT_1",
      EffectiveFrom: null,
      EffectiveTo: "2026-08-01T00:00:00.000Z",
    });
  });

  it("rejects a Form Template whose version key does not match its fields", () => {
    expect(() => mapFormTemplateItem({
      Title: "Đóng yêu cầu",
      TemplateCode: "CLOSE-DEFAULT",
      VersionForm: 2,
      TemplateCodeVersionKey: "CLOSE-DEFAULT_1",
      Action: "Close",
      ScopeType: "Default",
      ScopeValueKey: null,
      Priority: 100,
      Status: "Draft",
      EffectiveFrom: null,
      EffectiveTo: null,
    })).toThrow("TemplateCodeVersionKey");
  });

  it("maps SharePoint Ack to the domain Acknowledgement type", () => {
    const email = mapEmailTemplateItem({
      TemplateType: "Ack",
      VersionEmail: 2,
      ScopeType: "Project",
      ScopeValueKey: "PRJ-01",
      Priority: 10,
      Status: "Published",
      Subject: "Đã nhận {{TicketNumber}}",
      Body: "Nội dung {{Summary}}",
    });

    expect(email.templateType).toBe("Acknowledgement");
    expect(serializeEmailTemplate(email)).toMatchObject({
      TemplateType: "Ack",
      VersionEmail: 2,
      EmailTemplateVersionKey:
        "EMAIL::ACKNOWLEDGEMENT::PROJECT::PRJ-01::2",
    });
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

  it("pins Form Response to TemplateCode and Version", () => {
    const payload = serializeFormResponse({
      id: "local",
      ticketId: 9,
      templateCode: "CLOSE-DEFAULT",
      version: 1,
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
});
