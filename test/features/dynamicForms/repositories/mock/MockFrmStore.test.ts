import { MockFrmStore } from "@features/dynamicForms/repositories/mock/MockFrmStore";
import {
  INITIAL_MOCK_EMAIL_TEMPLATES,
  INITIAL_MOCK_FORM_FIELDS,
  INITIAL_MOCK_FORM_TEMPLATES,
  MOCK_RECOGNIZED_SCOPE_KEYS,
} from "@features/dynamicForms/repositories/mock/mockFrmSeeds";
import { validateTemplateDraft } from "@features/dynamicForms/services/policies/templateLifecyclePolicy";
import { validateFieldDefinitions } from "@features/dynamicForms/services/policies/fieldConfigurationPolicy";
import { getEmailTemplateDefinitionFindings } from "@features/dynamicForms/services/policies/emailTemplateValidationPolicy";
import { getEmailVariableFindings } from "@features/dynamicForms/services/policies/emailVariablePolicy";
import { getTemplateCodeVersionKey } from "@features/dynamicForms/services/policies/templateVersionPolicy";

describe("MockFrmStore & mockFrmSeeds", () => {
  it("clones data on read and write to prevent mutation", () => {
    const store = new MockFrmStore();
    const templates = store.getTemplates();
    expect(templates.length).toBeGreaterThan(0);

    // Mutate returned array
    (templates as any)[0].name = "MUTATED";

    // Original in store remains untouched
    const freshTemplates = store.getTemplates();
    expect(freshTemplates[0].name).not.toBe("MUTATED");
  });

  it("maintains isolated state per instance", () => {
    const store1 = new MockFrmStore();
    const store2 = new MockFrmStore();

    store1.setTemplates([]);
    expect(store1.getTemplates().length).toBe(0);
    expect(store2.getTemplates().length).toBeGreaterThan(0);
  });

  it("stores and retrieves fields by templateCode and version key", () => {
    const store = new MockFrmStore();
    const fields = store.getFields("TMP01", 1);
    expect(fields.length).toBeGreaterThan(0);
    expect(fields[0].fieldCode).toBe("SystemCode");

    const emptyFields = store.getFields("NONEXISTENT", 99);
    expect(emptyFields).toEqual([]);
  });

  it("generates deterministic response IDs when not provided", () => {
    const store = new MockFrmStore();
    const resp1 = store.addResponse({
      id: "",
      ticketId: 1,
      templateCode: "TMP01",
      version: 1,
      templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
      answers: { SystemCode: "SYS-01" },
      responseSummary: "Summary 1",
      submittedAt: new Date().toISOString(),
    });
    const resp2 = store.addResponse({
      id: "",
      ticketId: 1,
      templateCode: "TMP01",
      version: 1,
      templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
      answers: { SystemCode: "SYS-02" },
      responseSummary: "Summary 2",
      submittedAt: new Date().toISOString(),
    });

    expect(resp1.id).toBe("MOCK-RESP-1");
    expect(resp2.id).toBe("MOCK-RESP-2");
  });

  describe("Seed Data Validation with Policies", () => {
    it("ensures form template seeds pass draft lifecycle policy", () => {
      for (const template of INITIAL_MOCK_FORM_TEMPLATES) {
        if (template.status === "Draft") {
          const findings = validateTemplateDraft(template);
          expect(findings.filter((f) => f.severity === "blocking")).toEqual([]);
        }
      }
    });

    it("ensures seeded field definitions pass field configuration policy", () => {
      const key1 = getTemplateCodeVersionKey("TMP01", 1);
      const fields1 = INITIAL_MOCK_FORM_FIELDS[key1];
      expect(validateFieldDefinitions(fields1)).toEqual([]);

      const key2 = getTemplateCodeVersionKey("TMP02", 1);
      const fields2 = INITIAL_MOCK_FORM_FIELDS[key2];
      expect(validateFieldDefinitions(fields2)).toEqual([]);
    });

    it("ensures seeded email templates pass email validation policies", () => {
      for (const email of INITIAL_MOCK_EMAIL_TEMPLATES) {
        const defFindings = getEmailTemplateDefinitionFindings(email);
        const varFindings = getEmailVariableFindings(email.subject, email.body);
        expect(defFindings).toEqual([]);
        expect(varFindings).toEqual([]);
      }
    });

    it("has valid recognized scope keys for mock environment", () => {
      expect(MOCK_RECOGNIZED_SCOPE_KEYS["Project"]).toContain("MOCK-PRJ-01");
      expect(MOCK_RECOGNIZED_SCOPE_KEYS["Customer"]).toContain("MOCK-CUS-01");
      expect(MOCK_RECOGNIZED_SCOPE_KEYS["Severity"]).toContain("TEST-SEVERITY");
    });
  });
});
