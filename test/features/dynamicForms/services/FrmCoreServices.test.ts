import { createFrmTestRuntime, type IFrmTestActor } from "../fakes/frmTestBuilders";
import FormTemplateDraftPersistenceService from "@features/dynamicForms/services/FormTemplateDraftPersistenceService";
import FormTemplateLifecycleAccessGuard from "@features/dynamicForms/services/FormTemplateLifecycleAccessGuard";
import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";

const manager: IFrmTestActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

const engineer: IFrmTestActor = {
  isActive: true,
  roles: ["SupportEngineer"],
};

describe("DynamicForms - Core Services Suite", () => {
  describe("FieldDefinitionService", () => {
    it("keeps field configuration ordered and unique within a version", async () => {
      const { fieldService } = createFrmTestRuntime(manager);
      const saved = await fieldService.saveFields("CLOSE-DEFAULT", 2, [
        { fieldCode: "Second", label: "Second", type: "SingleLine", required: false, displayOrder: 2 },
        { fieldCode: "First", label: "First", type: "SingleLine", required: true, displayOrder: 1 },
      ]);
      expect(saved.map((item) => item.fieldCode)).toEqual(["First", "Second"]);
    });

    it("keeps Published template field definitions immutable", async () => {
      const { fieldService } = createFrmTestRuntime(manager);
      await expect(fieldService.saveFields("RESOLVE-DEFAULT", 1, [])).rejects.toThrow("Bản nháp");
    });
  });

  describe("FormTemplateDraftPersistenceService", () => {
    const template = { templateCode: "FRM-QA", version: 2, status: "Draft" } as any;
    const fields = [{ fieldCode: "summary", displayOrder: 1 }] as any;

    it("saves draft metadata before its fields", async () => {
      const lifecycle = { updateExistingDraft: jest.fn().mockResolvedValue(template) } as any;
      const fieldService = { saveFields: jest.fn().mockResolvedValue(fields) } as any;
      const service = new FormTemplateDraftPersistenceService(lifecycle, fieldService);

      await expect(service.save("FRM-QA", template, fields)).resolves.toEqual({ template, fields });
      expect(lifecycle.updateExistingDraft).toHaveBeenCalledWith(template);
      expect(fieldService.saveFields).toHaveBeenCalledWith("FRM-QA", 2, fields);
    });

    it("publishes only after the persisted draft and fields succeed", async () => {
      const published = { ...template, status: "Published" };
      const lifecycle = { updateExistingDraft: jest.fn().mockResolvedValue(template), publish: jest.fn().mockResolvedValue(published) } as any;
      const fieldService = { saveFields: jest.fn().mockResolvedValue(fields) } as any;
      const service = new FormTemplateDraftPersistenceService(lifecycle, fieldService);

      await expect(service.publish("FRM-QA", template, fields)).resolves.toEqual({ template: published, fields });
      expect(lifecycle.publish).toHaveBeenCalledWith("FRM-QA", 2);
    });
  });

  describe("FormTemplateLifecycleAccessGuard", () => {
    const customerScopeTemplate = { scope: { type: "Customer", valueKey: "CUS-A" } } as any;

    it("fails closed when permission or scope access is absent", async () => {
      const guard = new FormTemplateLifecycleAccessGuard(
        { can: () => false, canAccessScope: () => false } as any,
        { isActiveScopeKey: jest.fn().mockResolvedValue(true) } as any,
      );
      expect(() => guard.require("ManageTemplates")).toThrow("Cần quyền");
      expect(() => guard.requireScopeAccess("ManageTemplates", customerScopeTemplate.scope)).toThrow("phạm vi dữ liệu");
    });

    it("rejects inactive non-default scope and does not query Default", async () => {
      const isActiveScopeKey = jest.fn().mockResolvedValue(false);
      const guard = new FormTemplateLifecycleAccessGuard(
        { can: () => true, canAccessScope: () => true } as any,
        { isActiveScopeKey } as any,
      );
      await expect(guard.requireActiveScope(customerScopeTemplate)).rejects.toThrow("không hoạt động");
      await guard.requireActiveScope({ scope: { type: "Default" } } as any);
      expect(isActiveScopeKey).toHaveBeenCalledTimes(1);
    });
  });

  describe("RuntimeFormService", () => {
    it("resolves a Published template version and returns fields in display order", async () => {
      const { runtimeService } = createFrmTestRuntime(engineer);
      const form = await runtimeService.resolve({ action: "Resolve" });

      expect(form.template).toMatchObject({
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        status: "Published",
      });
      expect(form.fields.map((field) => field.displayOrder)).toEqual([1]);
    });

    it("denies runtime use when the actor is inactive", async () => {
      const { runtimeService } = createFrmTestRuntime({ isActive: false, roles: ["SupportEngineer"] });
      await expect(runtimeService.resolve({ action: "Resolve" })).rejects.toThrow("UseRuntimeForms");
    });

    it("refreshes authorization before resolving a consequential submission", async () => {
      const { runtimeService, authorization } = createFrmTestRuntime(engineer);
      const refresh = jest.fn().mockResolvedValue(undefined);
      (authorization as typeof authorization & { refresh: () => Promise<void> }).refresh = refresh;

      await runtimeService.resolveForSubmission({ action: "Resolve" });
      expect(refresh).toHaveBeenCalledTimes(1);
    });
  });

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
      const preview = service.previewEmail(sampleTemplate, { TicketNumber: "TKT-1001" });
      expect(preview.findings).toContainEqual({
        code: "EMAIL_SAMPLE_VALUE_MISSING",
        severity: "warning",
        message: "Biến 'Resolution' chưa có giá trị trong dữ liệu xem trước.",
      });
    });

    it("reports an invalid variable as a blocking finding", () => {
      const invalidTemplate: IEmailTemplate = { ...sampleTemplate, subject: "Đóng {{InvalidVar}}" };
      const preview = service.previewEmail(invalidTemplate, { InvalidVar: "123" });
      expect(preview.findings).toContainEqual(expect.objectContaining({
        severity: "blocking",
        message: expect.stringContaining("InvalidVar"),
      }));
    });

    it("rejects the retired ResolutionSummary variable", () => {
      const preview = service.previewEmail({ ...sampleTemplate, body: "{{ResolutionSummary}}" }, { ResolutionSummary: "legacy" });
      expect(preview.findings).toContainEqual(expect.objectContaining({
        code: "EMAIL_VARIABLE_NOT_ALLOWED",
        severity: "blocking",
      }));
    });

    it("reports unsafe script content as a blocking finding", () => {
      const unsafeTemplate: IEmailTemplate = { ...sampleTemplate, body: "Nội dung <script>alert(1)</script>" };
      const preview = service.previewEmail(unsafeTemplate, {});
      expect(preview.findings).toContainEqual(expect.objectContaining({
        severity: "blocking",
        message: expect.stringContaining("không an toàn"),
      }));
    });

    it("blocks publish preview when required Email Template content is empty", () => {
      const preview = service.previewEmail({ ...sampleTemplate, subject: "", body: "" }, {});
      expect(preview.findings).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: "EMAIL_SUBJECT_REQUIRED", severity: "blocking" }),
        expect.objectContaining({ code: "EMAIL_BODY_REQUIRED", severity: "blocking" }),
      ]));
    });
  });

  describe("FormResponseService", () => {
    it("stores a response pinned to TemplateCode and Version", async () => {
      const { responseService } = createFrmTestRuntime(manager);
      const result = await responseService.validateAndStore({
        ticketId: 17,
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: { ResolutionDetails: "Replaced failed component." },
      });
      expect(result.findings).toEqual([]);
      expect(result.response).toMatchObject({ ticketId: 17, templateCode: "RESOLVE-DEFAULT", version: 1 });
      expect(result.response?.responseSummary).toContain("Chi tiết xử lý");
    });

    it("does not persist an invalid required-field response", async () => {
      const { responseService } = createFrmTestRuntime(manager);
      const result = await responseService.validateAndStore({
        ticketId: 17,
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: {},
      });
      expect(result.findings[0].code).toBe("REQUIRED");
      expect(await responseService.listByTicket(17)).toHaveLength(0);
    });

    it("applies trusted workflow required-field overrides to validation and the stored snapshot", async () => {
      const { responseService } = createFrmTestRuntime(manager);
      const result = await responseService.validateAndStore({
        ticketId: 19,
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: {},
      }, { ResolutionDetails: false });

      expect(result.findings).toEqual([]);
      expect(result.response?.templateSnapshot?.fields[0].required).toBe(false);
    });

    it("keeps a historical response pinned after a later version is published", async () => {
      const { fieldService, lifecycleService, responseService } = createFrmTestRuntime(manager);
      const original = await responseService.validateAndStore({
        ticketId: 18,
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: { ResolutionDetails: "Thay thiết bị" },
      });

      const draft = await lifecycleService.reopenAsDraft("RESOLVE-DEFAULT");
      await fieldService.saveFields(draft.templateCode, draft.version, [{
        fieldCode: "NewResolutionDetails",
        label: "Chi tiết xử lý mới",
        type: "MultipleLines",
        required: true,
        displayOrder: 1,
      }]);
      await lifecycleService.publish(draft.templateCode, draft.version);
      const historical = await responseService.listByTicket(18);

      expect(original.response).toBeDefined();
      expect(historical).toEqual([
        expect.objectContaining({
          templateCode: "RESOLVE-DEFAULT",
          version: 1,
          answers: original.response?.answers,
          responseSummary: original.response?.responseSummary,
        }),
      ]);
      expect(historical[0].templateSnapshot?.fields[0].fieldCode).toBe("ResolutionDetails");
      expect(await responseService.validateStoredResponse(18, Number(original.response?.id), "Resolve")).toMatchObject({ valid: true });
    });

    it("rejects a stale business release submitted by TKT", async () => {
      const { responseService } = createFrmTestRuntime(manager);
      const result = await responseService.validateAndStore({
        ticketId: 17,
        templateCode: "RESOLVE-DEFAULT",
        version: 2,
        answers: { ResolutionDetails: "Stale release" },
      });
      expect(result.findings[0].code).toBe("TEMPLATE_NOT_PUBLISHED");
      expect(await responseService.listByTicket(17)).toHaveLength(0);
    });

    it("does not invent a SharePoint revision label from the business release", async () => {
      const { responseService, formTemplateRepository } = createFrmTestRuntime(manager);
      const template = await formTemplateRepository.get("RESOLVE-DEFAULT", 1);
      expect(template).toBeDefined();
      jest.spyOn(formTemplateRepository, "get").mockResolvedValue({
        ...template!,
        revisionLabel: undefined,
      });

      const result = await responseService.validateAndStore({
        ticketId: 19,
        templateCode: "RESOLVE-DEFAULT",
        version: 1,
        answers: { ResolutionDetails: "Không được lưu với revision giả." },
      });
      expect(result.findings[0].code).toBe("TEMPLATE_REVISION_UNAVAILABLE");
      expect(await responseService.listByTicket(19)).toHaveLength(0);
    });
  });
});
