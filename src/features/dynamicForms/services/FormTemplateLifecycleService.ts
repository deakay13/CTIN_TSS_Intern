import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import type {
  IFormTemplateDraftInput,
  IFormTemplateVersion,
} from "../models/formTemplate";
import { validateFieldDefinitions } from "./policies/fieldConfigurationPolicy";
import {
  assertDraftEditable,
  getBlockingFindingMessage,
  validateTemplateDraft,
} from "./policies/templateLifecyclePolicy";
import {
  createInitialFormTemplateDraft,
  getFormTemplateFamily,
  normalizeFormTemplateDraft,
  planNextFormTemplateDraft,
} from "./policies/templateVersionPolicy";
import { isFrmScopeAllowed } from "./policies/frmAuthorizationPolicy";

export default class FormTemplateLifecycleService {
  public constructor(
    private readonly templates: IFormTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
    private readonly scopes: IFrmScopeCatalogPort,
    private readonly capabilities: IFrmRuntimeCapabilities,
  ) {}

  public async list(signal?: AbortSignal): Promise<readonly IFormTemplateVersion[]> {
    this.require("ViewTemplates");
    return (await this.templates.list(signal)).filter((template) =>
      isFrmScopeAllowed(this.authorization, "ViewTemplates", template.scope),
    );
  }

  public async get(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<IFormTemplateVersion | undefined> {
    this.require("ViewTemplates");
    const template = await this.templates.get(templateCode, version, signal);
    return template && isFrmScopeAllowed(this.authorization, "ViewTemplates", template.scope)
      ? template
      : undefined;
  }

  public get canCreateIndependentVersions(): boolean {
    return this.capabilities.canCreateIndependentFormVersions;
  }

  public canPublish(
    draft: IFormTemplateVersion | undefined,
    fields: readonly IFormFieldDefinition[],
  ): boolean {
    if (!this.authorization.can("PublishTemplates")) return false;
    if (!this.capabilities.canPublishTemplates) return false;
    if (!draft || draft.status !== "Draft") return false;
    if (!fields) return false;
    const findings = this.getPublishFindings(draft, fields);
    if (hasBlockingFindings(findings)) return false;
    return true;
  }

  public canArchive(template: IFormTemplateVersion | undefined): boolean {
    return !!template
      && template.status === "Published"
      && this.authorization.can("ManageTemplates")
      && isFrmScopeAllowed(this.authorization, "ManageTemplates", template.scope);
  }

  public getCreateFamilyFindings(
    input: IFormTemplateDraftInput,
  ): readonly IFrmFinding[] {
    return validateTemplateDraft(createInitialFormTemplateDraft(input));
  }

  public getDraftFindings(
    draft: IFormTemplateVersion,
  ): readonly IFrmFinding[] {
    return validateTemplateDraft(normalizeFormTemplateDraft(draft));
  }

  public getPublishFindings(
    draft: IFormTemplateVersion,
    fields: readonly IFormFieldDefinition[],
  ): readonly IFrmFinding[] {
    const findings: IFrmFinding[] = [
      ...this.getDraftFindings(draft),
      ...validateFieldDefinitions(fields).map((message, index) => ({
        code: `INVALID_FIELD_DEFINITION_${index + 1}`,
        severity: "blocking" as const,
        message,
      })),
    ];
    if (fields.length === 0) {
      findings.push({
        code: "FORM_FIELDS_REQUIRED",
        severity: "blocking",
        message: "Template phải có ít nhất một Field trước khi Publish.",
      });
    }
    if (!isFrmScopeAllowed(this.authorization, "PublishTemplates", draft.scope)) {
      findings.push({
        code: "FRM_SCOPE_ACCESS_DENIED",
        severity: "blocking",
        fieldCode: "Scope",
        message: "Bạn không có Data Scope phù hợp để phát hành template này.",
      });
    }
    return findings;
  }

  public async getPublishFindingsAsync(
    draft: IFormTemplateVersion,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFrmFinding[]> {
    const findings = [...this.getPublishFindings(draft, fields)];
    const allTemplates = await this.templates.list();
    const sameScope = (left: IFormTemplateVersion, right: IFormTemplateVersion): boolean =>
      left.action === right.action &&
      left.scope.type === right.scope.type &&
      (left.scope.valueKey || "").trim().toLowerCase() === (right.scope.valueKey || "").trim().toLowerCase();
    const periodsOverlap = (left: IFormTemplateVersion, right: IFormTemplateVersion): boolean => {
      const leftStart = left.effectiveFrom ? new Date(left.effectiveFrom).getTime() : Number.NEGATIVE_INFINITY;
      const leftEnd = left.effectiveTo ? new Date(left.effectiveTo).getTime() : Number.POSITIVE_INFINITY;
      const rightStart = right.effectiveFrom ? new Date(right.effectiveFrom).getTime() : Number.NEGATIVE_INFINITY;
      const rightEnd = right.effectiveTo ? new Date(right.effectiveTo).getTime() : Number.POSITIVE_INFINITY;
      return leftStart <= rightEnd && rightStart <= leftEnd;
    };
    const conflict = allTemplates.find((candidate) =>
      candidate.status === "Published" &&
      !(candidate.templateCode === draft.templateCode && candidate.version === draft.version) &&
      sameScope(candidate, draft) &&
      candidate.priority === draft.priority &&
      periodsOverlap(candidate, draft),
    );
    if (conflict) {
      findings.push({
        code: "TEMPLATE_SCOPE_PRIORITY_CONFLICT",
        severity: "blocking",
        fieldCode: "Priority",
        message: `Template conflict với ${conflict.templateCode} v${conflict.version}: cùng Action, Scope, Priority và Effective period.`,
      });
    }
    if (["Resolve", "Close", "Escalate"].includes(draft.action)) {
      const hasDefaultFallback = allTemplates.some((candidate) =>
        candidate.action === draft.action &&
        candidate.scope.type === "Default" &&
        (candidate.status === "Published" || (
          candidate.templateCode === draft.templateCode && candidate.version === draft.version
        )),
      );
      if (!hasDefaultFallback) {
        findings.push({
          code: "MANDATORY_DEFAULT_FALLBACK_MISSING",
          severity: "blocking",
          fieldCode: "Scope",
          message: `Action ${draft.action} phải có Default fallback Published trước khi Publish.`,
        });
      }
    }
    return findings;
  }

  public async createNewFamily(
    input: IFormTemplateDraftInput,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    const draft = createInitialFormTemplateDraft(input);
    this.requireScopeAccess("ManageTemplates", draft.scope);
    this.assertValidDraft(draft);
    if (getFormTemplateFamily(
      await this.templates.listByTemplateCode(draft.templateCode),
      draft.templateCode,
    ).length) {
      throw new Error(
        `Mã mẫu '${draft.templateCode}' đã tồn tại. Hãy tạo phiên bản nháp tiếp theo từ mẫu hiện có.`,
      );
    }
    await this.assertActiveScope(draft);
    return this.templates.saveDraft(draft);
  }

  public async updateExistingDraft(
    draft: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    const normalized = normalizeFormTemplateDraft(draft);
    this.requireScopeAccess("ManageTemplates", normalized.scope);
    const stored = await this.requireTemplate(
      normalized.templateCode,
      normalized.version,
    );
    assertDraftEditable(stored);
    this.assertValidDraft(normalized);
    await this.assertActiveScope(normalized);
    return this.templates.saveDraft(normalized);
  }

  public async createNextDraft(
    templateCode: string,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    const versions = await this.templates.listByTemplateCode(templateCode);
    const plan = planNextFormTemplateDraft(versions, templateCode);
    if (plan.reused) {
      this.requireScopeAccess("ManageTemplates", plan.draft.scope);
      return plan.draft;
    }
    this.requireScopeAccess("ManageTemplates", plan.draft.scope);
    if (!this.capabilities.canCreateIndependentFormVersions) {
      throw new Error(
        "Cấu hình SharePoint hiện tại chỉ hỗ trợ một phiên bản cho mỗi mã mẫu. " +
        "Không thể tạo phiên bản mới cho tới khi khóa dữ liệu được điều chỉnh.",
      );
    }
    this.assertValidDraft(plan.draft);
    await this.assertActiveScope(plan.draft);
    const saved = await this.templates.saveDraft(plan.draft);
    if (!plan.source) return saved;
    const fields = await this.templates.getFields(
      plan.source.templateCode,
      plan.source.version,
    );
    await this.templates.saveFields(saved.templateCode, saved.version, fields);
    return saved;
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    this.require("PublishTemplates");
    if (!this.capabilities.canPublishTemplates) {
      throw new Error("Cấu hình môi trường hiện tại không cho phép phát hành mẫu.");
    }
    const draft = await this.requireTemplate(templateCode, version);
    this.requireScopeAccess("PublishTemplates", draft.scope);
    assertDraftEditable(draft);
    const fields = await this.templates.getFields(templateCode, version);
    const findings = await this.getPublishFindingsAsync(draft, fields);
    if (hasBlockingFindings(findings)) {
      throw new Error(getBlockingFindingMessage(findings));
    }
    const family = await this.templates.listByTemplateCode(templateCode);
    const previousPublished = family.find((candidate) =>
      candidate.status === "Published" && candidate.version !== version);

    const published = await this.templates.setStatus(templateCode, version, "Published");
    try {
      if (previousPublished) {
        await this.templates.setStatus(
          previousPublished.templateCode,
          previousPublished.version,
          "Archived",
        );
      }
      return published;
    } catch (error) {
      try {
        await this.templates.setStatus(templateCode, version, "Draft");
        if (previousPublished) {
          await this.templates.setStatus(
            previousPublished.templateCode,
            previousPublished.version,
            "Published",
          );
        }
      } catch {
        throw new Error("Publish chưa hoàn tất và reconciliation thất bại; cần đối soát trạng thái trên SharePoint.");
      }
      if (previousPublished) {
        try {
          await this.templates.setStatus(
            previousPublished.templateCode,
            previousPublished.version,
            "Published",
          );
        } catch {
          throw new Error(
            "Phát hành thất bại và không thể phục hồi phiên bản Đã phát hành trước. Cần đối soát trạng thái trên SharePoint.",
          );
        }
      }
      throw error;
    }
  }

  public async archive(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    const template = await this.requireTemplate(templateCode, version);
    this.requireScopeAccess("ManageTemplates", template.scope);
    if (template.status === "Archived") return template;
    if (template.status !== "Published") {
      throw new Error("Chỉ có thể Archive template đang Published.");
    }
    return this.templates.setStatus(templateCode, version, "Archived");
  }

  private require(permission: Parameters<IFrmAuthorizationPort["can"]>[0]): void {
    if (!this.authorization.can(permission)) {
      throw new Error(`Cần quyền '${permission}' để thực hiện thao tác này.`);
    }
  }

  private requireScopeAccess(
    permission: Parameters<IFrmAuthorizationPort["can"]>[0],
    scope: IFormTemplateVersion["scope"],
  ): void {
    if (!isFrmScopeAllowed(this.authorization, permission, scope)) {
      throw new Error(`Cần Data Scope phù hợp với phạm vi '${scope.type}' để thực hiện thao tác này.`);
    }
  }

  private async requireTemplate(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const template = await this.templates.get(templateCode, version);
    if (!template) throw new Error(`Không tìm thấy mẫu '${templateCode}' v${version}.`);
    return template;
  }

  private assertValidDraft(draft: IFormTemplateVersion): void {
    const findings = this.getDraftFindings(draft);
    if (hasBlockingFindings(findings)) {
      throw new Error(getBlockingFindingMessage(findings));
    }
  }

  private async assertActiveScope(
    draft: IFormTemplateVersion,
  ): Promise<void> {
    if (
      draft.scope.type !== "Default" &&
      !await this.scopes.isActiveScopeKey(
        draft.scope.type,
        draft.scope.valueKey || "",
      )
    ) {
      throw new Error(
        `Giá trị phạm vi ${draft.scope.type} '${draft.scope.valueKey}' không hoạt động.`,
      );
    }
  }
}
