import type { IFormFieldDefinition, IFormTemplateVersion, IEmailTemplate } from "@features/dynamicForms";
import { validateFormAnswers } from "@features/dynamicForms/services/policies/dynamicValueValidationPolicy";
import { validateEffectivePeriod } from "@features/dynamicForms/services/policies/effectivePeriodPolicy";
import { getEmailTemplateDefinitionFindings } from "@features/dynamicForms/services/policies/emailTemplateValidationPolicy";
import { getEmailVariableFindings, renderEmailVariables } from "@features/dynamicForms/services/policies/emailVariablePolicy";
import { EMAIL_VARIABLE_WHITELIST, emailVariableValuesFromTicket } from "@features/dynamicForms/models/emailTemplate";
import {
  normalizeDefaultValueForFieldType,
  normalizeValidationForFieldType,
  validateFieldDefinitions,
} from "@features/dynamicForms/services/policies/fieldConfigurationPolicy";
import { resolveRuntimeTemplate, TemplateResolutionError } from "@features/dynamicForms/services/policies/runtimeTemplateResolver";
import { getUnsafeContentFindings, assertSafePlainText } from "@features/dynamicForms/services/policies/safeContentPolicy";
import {
  createInitialFormTemplateDraft,
  getTemplateCodeVersionKey,
  normalizeTemplateCode,
  parseTemplateCodeVersionKey,
} from "@features/dynamicForms/services/policies/templateVersionPolicy";

const makeField = (
  type: IFormFieldDefinition["type"],
  overrides: Partial<IFormFieldDefinition> = {},
): IFormFieldDefinition => ({
  fieldCode: `Field${type}`,
  label: type,
  type,
  required: true,
  displayOrder: 1,
  ...overrides,
});

const makeTemplate = (
  overrides: Partial<IFormTemplateVersion>,
): IFormTemplateVersion => ({
  templateCode: "CLOSE-DEFAULT",
  name: "Default close",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 1,
  status: "Published",
  ...overrides,
});

const VALID_EMAIL_DRAFT: IEmailTemplate = {
  name: "Cập nhật tiến độ",
  templateType: "Progress",
  status: "Draft",
  scope: { type: "Default" },
  priority: 100,
  subject: "Cập nhật {{TicketNumber}}",
  body: "{{Summary}}",
};

describe("DynamicForms - Policies Suite", () => {
  describe("dynamicValueValidationPolicy", () => {
    it("validates representative values for all ten supported field types", () => {
      const cases: Array<[IFormFieldDefinition, unknown]> = [
        [makeField("SingleLine"), "text"],
        [makeField("MultipleLines"), "long text"],
        [makeField("Choice", { choices: ["A"] }), "A"],
        [makeField("MultiChoice", { choices: ["A", "B"] }), ["A", "B"]],
        [makeField("Number"), 3],
        [makeField("DateTime"), "2026-07-29T00:00:00.000Z"],
        [makeField("YesNo"), true],
        [makeField("User"), "support@example.com"],
        [makeField("Url"), "https://example.com"],
        [makeField("AttachmentLink"), "https://example.com/evidence.txt"],
      ];

      cases.forEach(([definition, value]) => {
        expect(validateFormAnswers([definition], { [definition.fieldCode]: value as never })).toEqual([]);
      });
    });

    it("rejects incompatible values for all ten supported field types", () => {
      const cases: Array<[IFormFieldDefinition, unknown]> = [
        [makeField("SingleLine"), 1],
        [makeField("MultipleLines"), false],
        [makeField("Choice", { choices: ["A"] }), "B"],
        [makeField("MultiChoice", { choices: ["A"] }), ["B"]],
        [makeField("Number"), "3"],
        [makeField("DateTime"), "not-a-date"],
        [makeField("YesNo"), "yes"],
        [makeField("User"), true],
        [makeField("Url"), "javascript:alert(1)"],
        [makeField("AttachmentLink"), "file:///evidence.txt"],
      ];

      cases.forEach(([definition, value]) => {
        expect(validateFormAnswers([definition], { [definition.fieldCode]: value as never })[0]).toMatchObject({
          fieldCode: definition.fieldCode,
          code: "INVALID_TYPE",
        });
      });
    });

    it("reports an invalid legacy regex as a finding instead of crashing runtime", () => {
      expect(validateFormAnswers(
        [makeField("SingleLine", { validation: { pattern: "[" } })],
        { FieldSingleLine: "value" },
      )).toEqual([expect.objectContaining({ code: "INVALID_PATTERN_CONFIGURATION" })]);
    });

    it("reports length and regex findings independently for configured text", () => {
      expect(validateFormAnswers(
        [makeField("SingleLine", { validation: { maxLength: 1, pattern: "^A$" } })],
        { FieldSingleLine: "ăd" },
      )).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: "MAX_LENGTH" }),
        expect.objectContaining({ code: "PATTERN" }),
      ]));
    });
  });

  describe("effectivePeriodPolicy", () => {
    it.each([
      ["2026-07-30T08:00:00.000Z", "2026-07-30T08:00:00.000Z"],
      ["2026-07-30T09:00:00.000Z", "2026-07-30T08:00:00.000Z"],
    ])("rejects an equal or reversed range", (effectiveFrom, effectiveTo) => {
      expect(validateEffectivePeriod(effectiveFrom, effectiveTo)).toContainEqual(
        expect.objectContaining({
          code: "INVALID_EFFECTIVE_PERIOD",
          severity: "blocking",
          fieldCode: "EffectiveTo",
        }),
      );
    });

    it.each([
      [undefined, undefined],
      ["2026-07-30T08:00:00.000Z", undefined],
      [undefined, "2026-07-30T09:00:00.000Z"],
      ["2026-07-30T08:00:00.000Z", "2026-07-30T09:00:00.000Z"],
    ])("accepts an open or strictly increasing period", (effectiveFrom, effectiveTo) => {
      expect(validateEffectivePeriod(effectiveFrom, effectiveTo)).toEqual([]);
    });
  });

  describe("emailTemplateValidationPolicy", () => {
    it("accepts a complete Draft definition", () => {
      expect(getEmailTemplateDefinitionFindings(VALID_EMAIL_DRAFT)).toEqual([]);
    });

    it("reports field-level blocking findings before publish confirmation", () => {
      const findings = getEmailTemplateDefinitionFindings({
        ...VALID_EMAIL_DRAFT,
        scope: { type: "Project" },
        priority: -1,
        subject: "",
        body: "",
      });

      expect(findings.map((finding) => finding.code)).toEqual(expect.arrayContaining([
        "EMAIL_PRIORITY_INVALID",
        "EMAIL_SCOPE_VALUE_REQUIRED",
        "EMAIL_SUBJECT_REQUIRED",
        "EMAIL_BODY_REQUIRED",
      ]));
      expect(findings.every((finding) => finding.severity === "blocking")).toBe(true);
    });

    it.each(["", "   "])("requires a non-empty name (%p)", (name) => {
      expect(getEmailTemplateDefinitionFindings({ ...VALID_EMAIL_DRAFT, name }))
        .toContainEqual(expect.objectContaining({
          code: "EMAIL_NAME_REQUIRED",
          fieldCode: "TemplateEmailName",
          severity: "blocking",
        }));
    });

    it("accepts 255 characters and rejects 256 characters", () => {
      expect(getEmailTemplateDefinitionFindings({ ...VALID_EMAIL_DRAFT, name: "a".repeat(255) })).toEqual([]);
      expect(getEmailTemplateDefinitionFindings({ ...VALID_EMAIL_DRAFT, name: "a".repeat(256) })).toContainEqual(
        expect.objectContaining({ code: "EMAIL_NAME_TOO_LONG", fieldCode: "TemplateEmailName" }),
      );
    });

    it("allows the same name for different Email identities", () => {
      const duplicateName = "Thông báo vận hành";
      expect(getEmailTemplateDefinitionFindings({ ...VALID_EMAIL_DRAFT, name: duplicateName })).toEqual([]);
      expect(getEmailTemplateDefinitionFindings({
        ...VALID_EMAIL_DRAFT,
        name: duplicateName,
        templateType: "Closure",
        scope: { type: "Project", valueKey: "PRJ-01" },
      })).toEqual([]);
    });
  });

  describe("emailVariablePolicy", () => {
    it("blocks unknown variables and unsafe content", () => {
      expect(getEmailVariableFindings("Ticket {{Unknown}}", "<script>alert(1)</script>")).toEqual(expect.arrayContaining([
        expect.objectContaining({
          code: "EMAIL_VARIABLE_NOT_ALLOWED",
          severity: "blocking",
          message: "Biến 'Unknown' không được phép sử dụng.",
        }),
        expect.objectContaining({
          code: "EMAIL_UNSAFE_CONTENT",
          severity: "blocking",
          message: "Không cho phép nội dung HTML hoặc mã lệnh không an toàn.",
        }),
      ]));
    });

    it("renders whitelist variables and reports missing sample values", () => {
      const preview = renderEmailVariables("{{TicketNumber}} - {{Summary}}", { TicketNumber: "TSS-001" });
      expect(preview.value).toBe("TSS-001 - ");
      expect(preview.findings).toContainEqual({
        code: "EMAIL_SAMPLE_VALUE_MISSING",
        severity: "warning",
        message: "Biến 'Summary' chưa có giá trị trong dữ liệu xem trước.",
      });
    });

    it("supports the contact and issue variables required by the approved email samples", () => {
      expect(EMAIL_VARIABLE_WHITELIST).toEqual(expect.arrayContaining([
        "RequesterName", "AssigneeName", "AssigneePhone", "IssueDescription",
      ]));

      const values = emailVariableValuesFromTicket({
        ticketCode: "TSS-001",
        subject: "Sự cố kết nối",
        description: "Không truy cập được hệ thống",
        statusKey: "InProgress",
        requesterName: "Nguyễn Văn A",
        assigneeName: "Trần Văn B",
        assigneePhone: "0900000000",
      });
      expect(values).toMatchObject({
        RequesterName: "Nguyễn Văn A",
        AssigneeName: "Trần Văn B",
        AssigneePhone: "0900000000",
        IssueDescription: "Không truy cập được hệ thống",
      });
    });
  });

  describe("fieldConfigurationPolicy", () => {
    const customField = (overrides: Partial<IFormFieldDefinition>): IFormFieldDefinition => ({
      fieldCode: "FieldCode",
      label: "Field label",
      type: "SingleLine",
      required: true,
      displayOrder: 1,
      ...overrides,
    });

    it("rejects duplicate field codes and display orders", () => {
      const findings = validateFieldDefinitions([
        customField({ fieldCode: "RootCause", displayOrder: 1 }),
        customField({ fieldCode: "rootcause", type: "MultipleLines", displayOrder: 1 }),
      ]);
      expect(findings.join(" ")).toContain("bị trùng");
    });

    it("rejects invalid Choice and type-specific validation before persistence", () => {
      const findings = validateFieldDefinitions([
        customField({ fieldCode: "Category", type: "Choice", choices: [], validation: { pattern: "[" } }),
        customField({ fieldCode: "Description", displayOrder: 2, validation: { minLength: 20, maxLength: 10 } }),
        customField({ fieldCode: "Effort", type: "Number", displayOrder: 3, validation: { min: 10, max: 5 } }),
      ]);
      expect(findings).toEqual(expect.arrayContaining([
        expect.stringContaining("ít nhất một lựa chọn"),
        expect.stringContaining("Độ dài tối thiểu"),
        expect.stringContaining("Giá trị tối thiểu"),
      ]));
    });

    it("requires scalar defaults for Choice and array defaults for MultiChoice", () => {
      const findings = validateFieldDefinitions([
        customField({ fieldCode: "SingleChoice", type: "Choice", choices: ["A", "B"], defaultValue: ["A"] }),
        customField({ fieldCode: "ManyChoices", type: "MultiChoice", displayOrder: 2, choices: ["A", "B"], defaultValue: "A" }),
      ]);
      expect(findings.join(" ")).toContain("lựa chọn đơn");
      expect(findings.join(" ")).toContain("nhiều lựa chọn");
    });

    it("normalizes defaults when switching between Choice and MultiChoice", () => {
      expect(normalizeDefaultValueForFieldType("Choice", ["A", "B"])).toBe("A");
      expect(normalizeDefaultValueForFieldType("MultiChoice", "A")).toEqual(["A"]);
      expect(normalizeDefaultValueForFieldType("Choice", [])).toBeUndefined();
    });

    it("drops hidden Text validation when a field changes to Choice", () => {
      expect(normalizeValidationForFieldType("Choice", { minLength: 10, maxLength: 1, pattern: "[" })).toBeUndefined();
      expect(validateFieldDefinitions([customField({
        type: "Choice",
        choices: ["A"],
        validation: { minLength: 10, maxLength: 1, pattern: "[" },
      })])).toEqual([]);
    });
  });

  describe("runtimeTemplateResolver", () => {
    it("prefers an exact SeverityCode scope over Default without using lookup id", () => {
      const result = resolveRuntimeTemplate([
        makeTemplate({}),
        makeTemplate({
          templateCode: "CLOSE-SEVERITY",
          scope: { type: "Severity", valueKey: "SEV-CRITICAL" },
          priority: 200,
        }),
      ], { action: "Close", severityCode: "SEV-CRITICAL" });
      expect(result.templateCode).toBe("CLOSE-SEVERITY");
    });

    it.each([
      ["Customer", "customerKey", "CUSTOMER-01"],
      ["Project", "projectKey", "PROJECT-01"],
      ["TicketType", "ticketTypeKey", "INCIDENT"],
      ["Severity", "severityCode", "SEV-HIGH"],
      ["Status", "statusKey", "IN-PROGRESS"],
    ] as const)("matches the %s business key and otherwise retains the Default fallback", (scopeType, contextKey, valueKey) => {
      const scoped = makeTemplate({
        templateCode: `CLOSE-${scopeType.toUpperCase()}`,
        scope: { type: scopeType, valueKey },
      });
      const matching = resolveRuntimeTemplate([makeTemplate({}), scoped], { action: "Close", [contextKey]: valueKey });
      const fallback = resolveRuntimeTemplate([makeTemplate({}), scoped], { action: "Close", [contextKey]: "OTHER" });

      expect(matching.templateCode).toBe(scoped.templateCode);
      expect(fallback.templateCode).toBe("CLOSE-DEFAULT");
    });

    it("uses the lower priority number among equally specific scopes", () => {
      const result = resolveRuntimeTemplate([
        makeTemplate({ templateCode: "CLOSE-P20", priority: 20 }),
        makeTemplate({ templateCode: "CLOSE-P10", priority: 10 }),
      ], { action: "Close" });
      expect(result.templateCode).toBe("CLOSE-P10");
    });

    it("excludes Draft, Archived, future, and expired versions", () => {
      const result = resolveRuntimeTemplate([
        makeTemplate({ status: "Draft", priority: 1 }),
        makeTemplate({ status: "Archived", priority: 2 }),
        makeTemplate({ effectiveFrom: "2030-01-01T00:00:00.000Z", priority: 3 }),
        makeTemplate({ effectiveTo: "2020-01-01T00:00:00.000Z", priority: 4 }),
        makeTemplate({ templateCode: "CLOSE-ELIGIBLE", priority: 5 }),
      ], { action: "Close", at: new Date("2026-07-29T00:00:00.000Z") });
      expect(result.templateCode).toBe("CLOSE-ELIGIBLE");
    });

    it("reports an ambiguous top-ranked result instead of choosing arbitrarily", () => {
      expect(() => resolveRuntimeTemplate([
        makeTemplate({ templateCode: "CLOSE-A", priority: 10 }),
        makeTemplate({ templateCode: "CLOSE-B", priority: 10 }),
      ], { action: "Close" })).toThrow(TemplateResolutionError);
    });

    it("reports no template when no Published fallback exists", () => {
      expect(() => resolveRuntimeTemplate([], { action: "Resolve" })).toThrow(TemplateResolutionError);
    });
  });

  describe("safeContentPolicy", () => {
    it("rejects <script> tags", () => {
      const input = "Xin chào <script>alert('xss')</script>";
      expect(getUnsafeContentFindings(input).length).toBeGreaterThan(0);
      expect(() => assertSafePlainText(input)).toThrow();
    });

    it("rejects <iframe>, <object>, and <embed> tags", () => {
      expect(getUnsafeContentFindings("Nội dung <iframe src='http://evil.com'></iframe>").length).toBeGreaterThan(0);
      expect(getUnsafeContentFindings("<object data='evil.swf'></object>").length).toBeGreaterThan(0);
      expect(getUnsafeContentFindings("<embed src='evil.swf'>").length).toBeGreaterThan(0);
    });

    it("rejects inline event handlers and javascript: URLs", () => {
      expect(getUnsafeContentFindings("<button onclick='doEvil()'>Click</button>").length).toBeGreaterThan(0);
      expect(getUnsafeContentFindings("<a href='javascript:alert(1)'>Link</a>").length).toBeGreaterThan(0);
    });

    it("accepts valid plain text and whitelist variable placeholders", () => {
      const plainText = "Kính gửi quý khách, sự cố của bạn đã được xử lý.";
      const withVariables = "Vé {{TicketNumber}} cho {{RequesterEmail}} đã đóng.";
      expect(getUnsafeContentFindings(plainText)).toEqual([]);
      expect(getUnsafeContentFindings(withVariables)).toEqual([]);
      expect(() => assertSafePlainText(plainText)).not.toThrow();
    });
  });

  describe("templateVersionPolicy", () => {
    it("owns TemplateCode normalization and TemplateCodeVersionKey generation", () => {
      expect(normalizeTemplateCode(" tmp01 ")).toBe("TMP01");
      expect(getTemplateCodeVersionKey(" tmp01 ", 2)).toBe("TMP01_2");
      expect(parseTemplateCodeVersionKey("TMP_01_2")).toEqual({ templateCode: "TMP_01", version: 2 });
    });

    it("creates a normalized unreleased Draft for a new family", () => {
      expect(createInitialFormTemplateDraft({
        templateCode: " tmp01 ",
        name: " Mẫu TMP01 ",
        action: "Close",
        scope: { type: "Default", valueKey: "ignored" },
        priority: 100,
      })).toEqual(expect.objectContaining({
        templateCode: "TMP01",
        name: "Mẫu TMP01",
        scope: { type: "Default", valueKey: undefined },
        version: 0,
        status: "Draft",
      }));
    });
  });
});
