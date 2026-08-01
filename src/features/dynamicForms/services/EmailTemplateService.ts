import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type {
  IEmailTemplateIdentity,
  IEmailTemplate,
} from "../models/emailTemplate";
import { normalizeEmailTemplate } from "../models/emailTemplate";
import type { IFrmFinding } from "../models/frmFinding";
import { getEmailVariableFindings } from "./policies/emailVariablePolicy";
import { getEmailTemplateDefinitionFindings } from "./policies/emailTemplateValidationPolicy";

export default class EmailTemplateService {
  public constructor(
    private readonly templates: IEmailTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
    private readonly capabilities: IFrmRuntimeCapabilities,
  ) {}

  public async list(
    signal?: AbortSignal,
  ): Promise<readonly IEmailTemplate[]> {
    this.require("ViewTemplates");
    return (await this.templates.list(signal)).map(normalizeEmailTemplate);
  }

  public canPublish(draft?: IEmailTemplate): boolean {
    if (!this.authorization.can("PublishTemplates")) return false;
    if (!this.capabilities.canPublishTemplates) return false;
    if (!draft || draft.status !== "Draft") return false;
    const findings = this.getDraftFindings(draft);
    if (findings.length > 0) return false;
    return true;
  }

  public canArchive(template?: IEmailTemplate): boolean {
    return this.authorization.can("ManageTemplates") &&
      template?.status === "Published";
  }

  public getDraftFindings(draft?: IEmailTemplate): readonly IFrmFinding[] {
    if (!draft) return [];
    return [
      ...getEmailTemplateDefinitionFindings(draft),
      ...getEmailVariableFindings(draft.subject, draft.body),
    ];
  }

  public async saveDraft(
    draft: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    this.require("ManageTemplates");
    const normalized = normalizeEmailTemplate(draft);
    this.assertValidDraft(normalized);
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
    this.assertValidDraft(draft);
    return normalizeEmailTemplate(
      await this.templates.publish(identity),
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
    return normalizeEmailTemplate(await this.templates.archive(identity));
  }

  private assertValidDraft(draft: IEmailTemplate): void {
    if (draft.status !== "Draft") {
      throw new Error("Chỉ có thể chỉnh sửa mẫu email ở trạng thái Bản nháp.");
    }
    const findings = this.getDraftFindings(draft);
    if (findings.length) {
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
}
