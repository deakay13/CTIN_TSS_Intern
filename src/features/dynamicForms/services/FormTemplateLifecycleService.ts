import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import type {
  IFormTemplateDraftInput,
  IFormTemplateRevision,
  IFormTemplateVersion,
} from "../models/formTemplate";
import { validateFieldDefinitions } from "./policies/fieldConfigurationPolicy";
import {
  assertDraftEditable,
  findTemplateResolutionConflict,
  getArchiveTemplateFindings,
  getBlockingFindingMessage,
  isMandatoryDefaultAction,
  isTemplateEffectiveAt,
  validateTemplateDraft,
} from "./policies/templateLifecyclePolicy";
import {
  createInitialFormTemplateDraft,
  getFormTemplateFamily,
  normalizeFormTemplateDraft,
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

  public async getCurrent(
    templateCode: string,
    signal?: AbortSignal,
  ): Promise<IFormTemplateVersion | undefined> {
    this.require("ViewTemplates");
    const template = (await this.templates.listByTemplateCode(templateCode, signal))[0];
    return template && isFrmScopeAllowed(this.authorization, "ViewTemplates", template.scope)
      ? template
      : undefined;
  }

  public canPublish(
    draft: IFormTemplateVersion | undefined,
    fields: readonly IFormFieldDefinition[],
  ): boolean {
    if (!this.canStartPublish(draft)) return false;
    if (!fields) return false;
    const findings = this.getPublishFindings(draft, fields);
    if (hasBlockingFindings(findings)) return false;
    return true;
  }

  public canStartPublish(draft: IFormTemplateVersion | undefined): boolean {
    return !!draft
      && draft.status === "Draft"
      && this.authorization.can("PublishTemplates")
      && this.capabilities.canPublishTemplates
      && isFrmScopeAllowed(this.authorization, "PublishTemplates", draft.scope);
  }

  public canArchive(template: IFormTemplateVersion | undefined): boolean {
    return !!template
      && template.status === "Published"
      && this.authorization.can("ManageTemplates")
      && isFrmScopeAllowed(this.authorization, "ManageTemplates", template.scope);
  }

  public async listVersions(
    itemId: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormTemplateRevision[]> {
    this.require("ViewTemplates");
    const revisions = await this.templates.listVersions(itemId, signal);
    return revisions.filter((revision) =>
      isFrmScopeAllowed(this.authorization, "ViewTemplates", revision.template.scope),
    );
  }

  public async getArchiveFindingsAsync(
    template: IFormTemplateVersion,
    at: Date = new Date(),
  ): Promise<readonly IFrmFinding[]> {
    return getArchiveTemplateFindings(
      template,
      await this.templates.list(),
      at,
    );
  }

  public async getCreateFamilyFindingsAsync(
    input: IFormTemplateDraftInput,
  ): Promise<readonly IFrmFinding[]> {
    const draft = createInitialFormTemplateDraft(input);
    const findings = [...validateTemplateDraft(draft)];
    if (hasBlockingFindings(findings)) return findings;

    const allTemplates = await this.templates.list();
    const conflictFinding = this.getResolutionConflictFinding(
      draft,
      allTemplates,
      "tạo bản nháp",
    );
    if (conflictFinding) findings.push(conflictFinding);
    return findings;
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
        message: "Biểu mẫu phải có ít nhất một trường được cấu hình trước khi phát hành.",
      });
    }
    if (!isFrmScopeAllowed(this.authorization, "PublishTemplates", draft.scope)) {
      findings.push({
        code: "FRM_SCOPE_ACCESS_DENIED",
        severity: "blocking",
        fieldCode: "Scope",
        message: "Bạn không có phạm vi dữ liệu phù hợp để phát hành biểu mẫu này.",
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
    const conflictFinding = this.getResolutionConflictFinding(
      draft,
      allTemplates,
      "phát hành",
    );
    if (conflictFinding) findings.push(conflictFinding);
    if (isMandatoryDefaultAction(draft.action)) {
      const at = new Date();
      const hasDefaultFallback = [
        ...allTemplates.filter((candidate) =>
          candidate.status === "Published"
          && candidate.templateCode !== draft.templateCode),
        draft,
      ].some((candidate) =>
        candidate.action === draft.action
        && candidate.scope.type === "Default"
        && isTemplateEffectiveAt(candidate, at));
      if (!hasDefaultFallback) {
        findings.push({
          code: "MANDATORY_DEFAULT_FALLBACK_MISSING",
          severity: "blocking",
          fieldCode: "Scope",
          message: "Giai đoạn xử lý này phải có một biểu mẫu Mặc định đang hiệu lực trước khi phát hành.",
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
    const allTemplates = await this.templates.list();
    if (getFormTemplateFamily(allTemplates, draft.templateCode).length) {
      throw new Error(
        `Mã biểu mẫu '${draft.templateCode}' đã tồn tại. Hãy tạo phiên bản nháp tiếp theo từ biểu mẫu hiện có.`,
      );
    }
    const conflictFinding = this.getResolutionConflictFinding(
      draft,
      allTemplates,
      "tạo bản nháp",
    );
    if (conflictFinding) throw new Error(conflictFinding.message);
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

  public async reopenAsDraft(
    templateCode: string,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    const current = (await this.templates.listByTemplateCode(templateCode))[0];
    if (!current) throw new Error(`Không tìm thấy biểu mẫu '${templateCode}'.`);
    this.requireScopeAccess("ManageTemplates", current.scope);
    if (current.status === "Draft") return current;
    return this.templates.setStatus(current.templateCode, current.version, "Draft");
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    this.require("PublishTemplates");
    if (!this.capabilities.canPublishTemplates) {
      throw new Error("Cấu hình môi trường hiện tại không cho phép phát hành biểu mẫu.");
    }
    const draft = await this.requireTemplate(templateCode, version);
    this.requireScopeAccess("PublishTemplates", draft.scope);
    assertDraftEditable(draft);
    const fields = await this.templates.getFields(templateCode, version);
    const findings = await this.getPublishFindingsAsync(draft, fields);
    if (hasBlockingFindings(findings)) {
      throw new Error(getBlockingFindingMessage(findings));
    }
    const published = await this.templates.setStatus(templateCode, version, "Published");
    const authoritative = await this.templates.get(templateCode, published.version);
    if (!authoritative || authoritative.status !== "Published"
      || authoritative.version !== draft.version + 1) {
      throw new Error("SharePoint chưa xác nhận phiên bản đã phát hành. Biểu mẫu cần được đối soát trước khi sử dụng.");
    }
    return authoritative;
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
      throw new Error("Chỉ có thể lưu trữ biểu mẫu đã phát hành.");
    }
    const findings = await this.getArchiveFindingsAsync(template);
    if (hasBlockingFindings(findings)) {
      throw new Error(getBlockingFindingMessage(findings));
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
      throw new Error("Bạn không có phạm vi dữ liệu phù hợp để thực hiện thao tác này.");
    }
  }

  private async requireTemplate(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const template = await this.templates.get(templateCode, version);
    if (!template) throw new Error(`Không tìm thấy biểu mẫu '${templateCode}' v${version}.`);
    return template;
  }

  private assertValidDraft(draft: IFormTemplateVersion): void {
    const findings = this.getDraftFindings(draft);
    if (hasBlockingFindings(findings)) {
      throw new Error(getBlockingFindingMessage(findings));
    }
  }

  private getResolutionConflictFinding(
    draft: IFormTemplateVersion,
    allTemplates: readonly IFormTemplateVersion[],
    operation: "tạo bản nháp" | "phát hành",
  ): IFrmFinding | undefined {
    const conflict = findTemplateResolutionConflict(draft, allTemplates);
    if (!conflict) return undefined;
    const conflictVersion = conflict.version > 0
      ? `v${conflict.version}`
      : "bản nháp chưa phát hành";
    return {
      code: "TEMPLATE_SCOPE_PRIORITY_CONFLICT",
      severity: "blocking",
      fieldCode: "Priority",
      message: `Không thể ${operation} vì biểu mẫu trùng quy tắc áp dụng với ${conflict.templateCode} (${conflictVersion}): cùng Giai đoạn xử lý, Phạm vi, Độ ưu tiên và Thời gian hiệu lực.`,
    };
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
