import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type {
  IEmailTemplateIdentity,
  IEmailTemplate,
} from "../models/emailTemplate";
import { normalizeEmailTemplate } from "../models/emailTemplate";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import { getEmailVariableFindings } from "./policies/emailVariablePolicy";
import { getEmailTemplateDefinitionFindings } from "./policies/emailTemplateValidationPolicy";
import { isFrmScopeAllowed } from "./policies/frmAuthorizationPolicy";

export default class EmailTemplateService {
  public constructor(
    private readonly templates: IEmailTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
    private readonly scopes: IFrmScopeCatalogPort,
    private readonly capabilities: IFrmRuntimeCapabilities,
  ) {}

  public async list(
    signal?: AbortSignal,
  ): Promise<readonly IEmailTemplate[]> {
    this.require("ViewTemplates");
    return (await this.templates.list(signal))
      .map(normalizeEmailTemplate)
      .filter((template) => isFrmScopeAllowed(
        this.authorization,
        "ViewTemplates",
        template.scope,
      ));
  }

  public getScopeCatalogPort(): IFrmScopeCatalogPort {
    return this.scopes;
  }

  public canPublish(draft?: IEmailTemplate): boolean {
    if (!this.canStartPublish(draft)) return false;
    const findings = this.getDraftFindings(draft);
    if (findings.length > 0) return false;
    return true;
  }

  /**
   * Answers only whether the current actor and runtime may attempt to publish
   * this Draft. Full synchronous and catalog-backed validation still runs
   * before a confirmation dialog is opened and again before persistence.
   */
  public canStartPublish(draft?: IEmailTemplate): boolean {
    return this.authorization.can("PublishTemplates") &&
      this.capabilities.canPublishTemplates &&
      draft?.status === "Draft" &&
      isFrmScopeAllowed(this.authorization, "PublishTemplates", draft.scope);
  }

  public canArchive(template?: IEmailTemplate): boolean {
    return this.authorization.can("ManageTemplates") &&
      template?.status === "Published" &&
      isFrmScopeAllowed(this.authorization, "ManageTemplates", template.scope);
  }

  public getDraftFindings(draft?: IEmailTemplate): readonly IFrmFinding[] {
    if (!draft) return [];
    return [
      ...getEmailTemplateDefinitionFindings(draft),
      ...getEmailVariableFindings(draft.subject, draft.body),
    ];
  }

  public async validateDraft(
    draft?: IEmailTemplate,
  ): Promise<readonly IFrmFinding[]> {
    if (!draft) return [];
    const normalized = normalizeEmailTemplate(draft);
    const findings = [...this.getDraftFindings(normalized)];
    const scope = normalized.scope;
    if (scope.type === "Default" || !scope.valueKey?.trim()) {
      return findings;
    }

    try {
      const isActive = await this.scopes.isActiveScopeKey(
        scope.type,
        scope.valueKey,
      );
      if (!isActive) {
        findings.push({
          code: "EMAIL_SCOPE_VALUE_INACTIVE",
          severity: "blocking",
          fieldCode: "ScopeValueKey",
          message: "Giá trị phạm vi không tồn tại hoặc không còn hoạt động.",
        });
      }
    } catch {
      findings.push({
        code: "EMAIL_SCOPE_VALUE_UNVERIFIED",
        severity: "blocking",
        fieldCode: "ScopeValueKey",
        message: "Không thể xác minh giá trị phạm vi. Vui lòng thử lại.",
      });
    }
    return findings;
  }

  public async saveDraft(
    draft: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    this.require("ManageTemplates");
    const normalized = normalizeEmailTemplate(draft);
    this.requireScopeAccess("ManageTemplates", normalized.scope);
    await this.assertValidDraft(normalized);
    const existing = await this.templates.get({
      templateType: normalized.templateType,
      scope: normalized.scope,
    });
    if (existing && existing.status !== "Draft") {
      throw new Error(
        "Không thể ghi đè mẫu email đã phát hành hoặc lưu trữ.",
      );
    }
    return normalizeEmailTemplate(
      await this.templates.saveDraft(normalized),
    );
  }

  public async publish(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    this.require("PublishTemplates");
    if (!this.capabilities.canPublishTemplates) {
      throw new Error("Cấu hình môi trường hiện tại không cho phép phát hành mẫu email.");
    }
    const storedDraft = await this.templates.get(identity);
    const draft = storedDraft
      ? normalizeEmailTemplate(storedDraft)
      : undefined;
    if (!draft) {
      throw new Error(
        `Không tìm thấy mẫu email ${identity.templateType}.`,
      );
    }
    this.requireScopeAccess("PublishTemplates", draft.scope);
    await this.assertValidDraft(draft, true);
    return normalizeEmailTemplate(
      await this.templates.setStatus(identity, "Published"),
    );
  }

  public async archive(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    this.require("ManageTemplates");
    const stored = await this.templates.get(identity);
    if (!stored || stored.status !== "Published") {
      throw new Error("Chỉ có thể lưu trữ mẫu email đã phát hành.");
    }
    this.requireScopeAccess("ManageTemplates", stored.scope);
    return normalizeEmailTemplate(
      await this.templates.setStatus(identity, "Archived"),
    );
  }

  private async assertValidDraft(draft: IEmailTemplate, checkConflicts = false): Promise<void> {
    if (draft.status !== "Draft") {
      throw new Error("Chỉ có thể chỉnh sửa mẫu email ở trạng thái Bản nháp.");
    }
    const findings = await this.validateDraft(draft);
    if (hasBlockingFindings(findings)) {
      throw new Error(findings.map((finding) => finding.message).join(" "));
    }
    if (!checkConflicts) return;
    const conflict = (await this.templates.list()).find((candidate) =>
      candidate.status === "Published" &&
      candidate.templateType === draft.templateType &&
      candidate.scope.type === draft.scope.type &&
      (candidate.scope.valueKey || "").trim().toLowerCase() === (draft.scope.valueKey || "").trim().toLowerCase() &&
      candidate.priority === draft.priority,
    );
    if (conflict) {
      throw new Error("Email template bị conflict với Published template cùng TemplateType, Scope và Priority.");
    }
  }

  private require(
    permission: Parameters<IFrmAuthorizationPort["can"]>[0],
  ): void {
    if (!this.authorization.can(permission)) {
      throw new Error(`Cần quyền '${permission}' để thực hiện thao tác này.`);
    }
  }

  private requireScopeAccess(
    permission: Parameters<IFrmAuthorizationPort["can"]>[0],
    scope: IEmailTemplate["scope"],
  ): void {
    if (!isFrmScopeAllowed(this.authorization, permission, scope)) {
      throw new Error(`Cần Data Scope phù hợp với phạm vi '${scope.type}' để thực hiện thao tác này.`);
    }
  }
}
