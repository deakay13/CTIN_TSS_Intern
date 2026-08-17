import type { IEmailTemplate, IFormFieldDefinition, IFormResponse, IFormTemplateVersion, IFrmScopeCatalogPort } from "@features/dynamicForms";
import MockEmailTemplateRepository from "@features/dynamicForms/repositories/mock/MockEmailTemplateRepository";
import MockFormResponseRepository from "@features/dynamicForms/repositories/mock/MockFormResponseRepository";
import MockFormTemplateRepository from "@features/dynamicForms/repositories/mock/MockFormTemplateRepository";
import MockFrmScopeCatalogPort from "@features/dynamicForms/repositories/mock/MockFrmScopeCatalogPort";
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

describe("DynamicForms - Mock Repositories Suite", () => {
  describe("MockFrmStore & mockFrmSeeds", () => {
    it("clones data on read and write to prevent mutation", () => {
      const store = new MockFrmStore();
      const templates = store.getTemplates();
      expect(templates.length).toBeGreaterThan(0);

      (templates as any)[0].name = "MUTATED";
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

  describe("MockEmailTemplateRepository", () => {
    const identity = { templateType: "Acknowledgement" as const, scope: { type: "Default" as const } };

    it("resolves Email identity by type and scope without a version", async () => {
      const repository = new MockEmailTemplateRepository(new MockFrmStore());
      const template = await repository.get(identity);
      expect(template).toMatchObject(identity);
      expect(template).not.toHaveProperty("version");
    });

    it("saves a Draft and performs a technical status update", async () => {
      const repository = new MockEmailTemplateRepository(new MockFrmStore());
      const draft: IEmailTemplate = {
        name: "Cập nhật dự án",
        templateType: "Progress",
        scope: { type: "Project", valueKey: "MOCK-PRJ-01" },
        priority: 20,
        status: "Draft",
        subject: "Cập nhật {{TicketNumber}}",
        body: "{{Summary}}",
      };
      await repository.saveDraft(draft);
      const published = await repository.setStatus({ templateType: draft.templateType, scope: draft.scope }, "Published");
      expect(published.status).toBe("Published");
    });

    it("provides the raw stored template for service lifecycle decisions", async () => {
      const repository = new MockEmailTemplateRepository(new MockFrmStore());
      await expect(repository.saveDraft({ ...(await repository.get(identity))!, status: "Draft" })).resolves.toMatchObject({ status: "Draft" });
    });

    it("does not own archive lifecycle rules", async () => {
      const repository = new MockEmailTemplateRepository(new MockFrmStore());
      expect((await repository.setStatus(identity, "Archived")).status).toBe("Archived");
    });
  });

  describe("MockFormResponseRepository", () => {
    let store: MockFrmStore;
    let repo: MockFormResponseRepository;

    beforeEach(() => {
      store = new MockFrmStore();
      repo = new MockFormResponseRepository(store);
    });

    it("creates form response and pins historical templateCode and version", async () => {
      const responseInput: IFormResponse = {
        id: "",
        ticketId: 101,
        templateCode: "TMP01",
        version: 1,
        templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
        answers: { SystemCode: "SYS-CRITICAL" },
        responseSummary: "Mã hệ thống: SYS-CRITICAL",
        submittedAt: new Date().toISOString(),
      };

      const created = await repo.create(responseInput);
      expect(created.id).toBeDefined();
      expect(created.ticketId).toBe(101);
      expect(created.templateCode).toBe("TMP01");
      expect(created.version).toBe(1);

      const ticketResponses = await repo.listByTicket(101);
      expect(ticketResponses.length).toBe(1);
      expect(ticketResponses[0].answers).toEqual({ SystemCode: "SYS-CRITICAL" });
    });

    it("filters responses strictly by ticketId", async () => {
      await repo.create({
        id: "R1",
        ticketId: 101,
        templateCode: "TMP01",
        version: 1,
        templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
        answers: {},
        responseSummary: "",
        submittedAt: new Date().toISOString(),
      });
      await repo.create({
        id: "R2",
        ticketId: 102,
        templateCode: "TMP01",
        version: 1,
        templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
        answers: {},
        responseSummary: "",
        submittedAt: new Date().toISOString(),
      });

      const ticket101Responses = await repo.listByTicket(101);
      expect(ticket101Responses.length).toBe(1);
      expect(ticket101Responses[0].id).toBe("R1");

      const ticket102Responses = await repo.listByTicket(102);
      expect(ticket102Responses.length).toBe(1);
      expect(ticket102Responses[0].id).toBe("R2");
    });
  });

  describe("MockFormTemplateRepository", () => {
    let store: MockFrmStore;
    let repo: MockFormTemplateRepository;

    beforeEach(() => {
      store = new MockFrmStore();
      repo = new MockFormTemplateRepository(store);
    });

    it("lists all form templates and filters by templateCode", async () => {
      const all = await repo.list();
      expect(all.length).toBeGreaterThan(0);

      const family = await repo.listByTemplateCode("TMP01");
      expect(family.length).toBe(1);
      expect(family.every((t) => t.templateCode === "TMP01")).toBe(true);
    });

    it("gets the current item by templateCode while keeping compatibility version argument", async () => {
      const t1 = await repo.get("TMP01", 1);
      expect(t1).toBeDefined();
      expect(t1?.version).toBe(1);
      expect(t1?.status).toBe("Published");

      const current = await repo.get("TMP01", 99);
      expect(current).toEqual(t1);
    });

    it("saves a new draft and updates existing draft in place", async () => {
      const draftInput: IFormTemplateVersion = {
        templateCode: "TMP03",
        name: "Mẫu mới",
        action: "Create",
        scope: { type: "Default" },
        priority: 100,
        version: 0,
        status: "Draft",
      };

      const saved = await repo.saveDraft(draftInput);
      expect(saved.templateCode).toBe("TMP03");
      expect(saved.version).toBe(0);

      const updated = await repo.saveDraft({ ...saved, name: "Mẫu mới cập nhật" });
      expect(updated.name).toBe("Mẫu mới cập nhật");
    });

    it("does not create a second row for an existing TemplateCode", async () => {
      const duplicateDraft: IFormTemplateVersion = {
        templateCode: "TMP01",
        name: "Mẫu trùng draft",
        action: "Create",
        scope: { type: "Default" },
        priority: 100,
        version: 3,
        status: "Draft",
      };
      await expect(repo.saveDraft(duplicateDraft)).rejects.toThrow("Bản nháp");
    });

    it("keeps Published and Archived items read-only", async () => {
      const publishedOverwrite: IFormTemplateVersion = {
        templateCode: "TMP01",
        name: "Mẫu đè",
        action: "Create",
        scope: { type: "Default" },
        priority: 100,
        version: 1,
        status: "Draft",
      };
      await expect(repo.saveDraft(publishedOverwrite)).rejects.toThrow("Bản nháp");
    });

    it("performs a narrow status update for the requested template version", async () => {
      const published = await repo.setStatus("TMP01", 1, "Published");
      expect(published.status).toBe("Published");
      expect((await repo.get("TMP01", 1))?.status).toBe("Published");

      const archived = await repo.setStatus("TMP01", published.version, "Archived");
      expect(archived.status).toBe("Archived");
    });

    it("manages one authoritative field set for the TemplateCode", async () => {
      const v1Fields = await repo.getFields("TMP01", 1);
      expect(v1Fields.length).toBeGreaterThan(0);

      const newFields: IFormFieldDefinition[] = [
        { fieldCode: "NewField", label: "Trường mới v2", type: "SingleLine", required: true, displayOrder: 1 },
      ];

      const savedFields = await repo.saveFields("TMP01", 2, newFields);
      expect(savedFields.length).toBe(1);
      expect(savedFields[0].fieldCode).toBe("NewField");

      const v1FieldsAfter = await repo.getFields("TMP01", 1);
      expect(v1FieldsAfter).toEqual(newFields);
    });

    it("uses the requested template identity for raw field storage", async () => {
      await expect(repo.saveFields("TMP01", 1, [])).resolves.toEqual([]);
    });
  });

  describe("MockFrmScopeCatalogPort", () => {
    let scopePort: MockFrmScopeCatalogPort;

    beforeEach(() => {
      scopePort = new MockFrmScopeCatalogPort();
    });

    it("validates Default scope only when valueKey is empty or whitespace", async () => {
      expect(await scopePort.isActiveScopeKey("Default", "")).toBe(true);
      expect(await scopePort.isActiveScopeKey("Default", "   ")).toBe(true);
      expect(await scopePort.isActiveScopeKey("Default", "ANYTHING")).toBe(false);
    });

    it("validates seeded scope keys for Project, Customer, Severity, TicketType, and Status", async () => {
      expect(await scopePort.isActiveScopeKey("Project", "MOCK-PRJ-01")).toBe(true);
      expect(await scopePort.isActiveScopeKey("Project", "mock-prj-01")).toBe(true);
      expect(await scopePort.isActiveScopeKey("Customer", "MOCK-CUS-01")).toBe(true);
      expect(await scopePort.isActiveScopeKey("Severity", "TEST-SEVERITY")).toBe(true);
      expect(await scopePort.isActiveScopeKey("TicketType", "MOCK-TICKET-TYPE")).toBe(true);
      expect(await scopePort.isActiveScopeKey("Status", "MOCK-STATUS")).toBe(true);
    });

    it("rejects non-seeded or arbitrary scope keys", async () => {
      expect(await scopePort.isActiveScopeKey("Project", "UNKN-PRJ-999")).toBe(false);
      expect(await scopePort.isActiveScopeKey("Customer", "RANDOM-CUSTOMER")).toBe(false);
      expect(await scopePort.isActiveScopeKey("Severity", "MAJOR")).toBe(false);
      expect(await scopePort.isActiveScopeKey("Project", "")).toBe(false);
    });

    it("does not expose hard-coded preview tickets", () => {
      expect((scopePort as IFrmScopeCatalogPort).listSampleTickets).toBeUndefined();
    });
  });
});
