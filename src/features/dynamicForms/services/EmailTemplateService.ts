import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type {
  IEmailTemplate,
  IEmailTemplateIdentity,
} from "../models/emailTemplate";
import {
  isSameEmailTemplateIdentity,
  normalizeEmailTemplate,
} from "../models/emailTemplate";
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

  public canCreateEditDraft(template?: IEmailTemplate): boolean {
    return this.authorization.can("ManageTemplates") &&
      template?.status === "Published" &&
      !!template.id &&
      isFrmScopeAllowed(this.authorization, "ManageTemplates", template.scope);
  }

  public async createEditDraft(template: IEmailTemplate): Promise<IEmailTemplate> {
    if (!this.canCreateEditDraft(template)) {
      throw new Error("Không thể tạo bản nháp chỉnh sửa từ mẫu email này.");
    }
    const conflict = (await this.templates.list()).find((candidate) =>
      candidate.status === "Draft" &&
      isSameEmailTemplateIdentity(candidate, template));
    if (conflict) {
      throw new Error(
        `Đã có bản nháp “${conflict.name}” đang chỉnh sửa cho loại và phạm vi này.`,
      );
    }
    const editSuffix = " - chỉnh sửa";
    return {
      ...normalizeEmailTemplate(template),
      id: undefined,
      name: `${template.name.slice(0, 255 - editSuffix.length)}${editSuffix}`,
      status: "Draft",
    };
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
    const existing = normalized.id
      ? await this.templates.getById(normalized.id)
      : undefined;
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
    draftToPublish: IEmailTemplate | IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    this.require("PublishTemplates");
    if (!this.capabilities.canPublishTemplates) {
      throw new Error("Cấu hình môi trường hiện tại không cho phép phát hành mẫu email.");
    }
    const persistedId = "id" in draftToPublish
      ? draftToPublish.id
      : undefined;
    const storedDraft = persistedId
      ? await this.templates.getById(persistedId)
      : (await this.templates.list()).find((candidate) =>
        candidate.status === "Draft" &&
        isSameEmailTemplateIdentity(candidate, draftToPublish));
    const draft = storedDraft
      ? normalizeEmailTemplate(storedDraft)
      : undefined;
    if (!draft) {
      throw new Error(
        "Không tìm thấy bản nháp mẫu email cần phát hành.",
      );
    }
    const draftId = draft.id;
    if (draftId === undefined) {
      throw new Error(
        "Bản nháp mẫu email chưa có ID SharePoint. Hãy lưu bản nháp trước khi phát hành.",
      );
    }
    this.requireScopeAccess("PublishTemplates", draft.scope);
    await this.assertValidDraft(draft);
    const published = (await this.templates.list()).find((candidate) =>
      candidate.id !== draftId &&
      candidate.status === "Published" &&
      isSameEmailTemplateIdentity(candidate, draft));
    if (published?.id) {
      await this.templates.setStatusById(published.id, "Archived");
    }
    try {
      return normalizeEmailTemplate(
        await this.templates.setStatusById(draftId, "Published"),
      );
    } catch (reason) {
      if (published?.id) {
        try {
          await this.templates.setStatusById(published.id, "Published");
        } catch {
          // Best-effort compensation; preserve the original publish failure.
        }
      }
      throw reason;
    }
  }

  public async archive(
    template: IEmailTemplate | IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    this.require("ManageTemplates");
    const stored = "id" in template && template.id
      ? await this.templates.getById(template.id)
      : (await this.templates.list()).find((candidate) =>
        candidate.status === "Published" &&
        isSameEmailTemplateIdentity(candidate, template));
    if (!stored || stored.status !== "Published") {
      throw new Error("Chỉ có thể lưu trữ mẫu email đã phát hành.");
    }
    this.requireScopeAccess("ManageTemplates", stored.scope);
    return normalizeEmailTemplate(
      await this.templates.setStatusById(stored.id!, "Archived"),
    );
  }

  private async assertValidDraft(draft: IEmailTemplate): Promise<void> {
    if (draft.status !== "Draft") {
      throw new Error("Chỉ có thể chỉnh sửa mẫu email ở trạng thái Bản nháp.");
    }
    const findings = await this.validateDraft(draft);
    if (hasBlockingFindings(findings)) {
      throw new Error(findings.map((finding) => finding.message).join(" "));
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
      throw new Error("Bạn không có phạm vi dữ liệu phù hợp để thực hiện thao tác này.");
    }
  }
}
