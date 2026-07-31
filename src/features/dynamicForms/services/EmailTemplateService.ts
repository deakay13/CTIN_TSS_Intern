import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type {
  IEmailTemplateDraftIdentity,
  IEmailTemplateIdentity,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
import {
  isSameEmailTemplateSeries,
  normalizeEmailTemplateVersion,
} from "../models/emailTemplate";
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
  ): Promise<readonly IEmailTemplateVersion[]> {
    this.require("ViewTemplates");
    return (await this.templates.list(signal)).map(normalizeEmailTemplateVersion);
  }

  public canPublish(draft?: IEmailTemplateVersion): boolean {
    if (!this.authorization.can("PublishTemplates")) return false;
    if (!this.capabilities.canPublishTemplates) return false;
    if (!draft || draft.status !== "Draft") return false;
    const findings = [
      ...getEmailTemplateDefinitionFindings(draft),
      ...getEmailVariableFindings(draft.subject, draft.body),
    ];
    if (findings.length > 0) return false;
    return true;
  }

  public async saveDraft(
    draft: IEmailTemplateVersion,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    const normalized = normalizeEmailTemplateVersion(draft);
    this.assertValidDraft(normalized);
    return normalizeEmailTemplateVersion(
      await this.templates.saveDraft(normalized),
    );
  }

  public async createNextDraft(
    identity: IEmailTemplateDraftIdentity,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    if (!this.capabilities.canCreateIndependentEmailVersions) {
      throw new Error(
        "Cấu hình SharePoint hiện tại chưa cho phép tạo phiên bản mẫu email mới.",
      );
    }
    const versions = (await this.templates.list())
      .map(normalizeEmailTemplateVersion)
      .filter((template) => isSameEmailTemplateSeries(template, identity));
    if (!versions.length) {
      throw new Error(`Không tìm thấy mẫu email ${identity.templateType}.`);
    }
    if (versions.some((template) => template.status === "Draft")) {
      throw new Error(
        `Mẫu email ${identity.templateType} đã có một phiên bản Bản nháp.`,
      );
    }
    const source = versions
      .slice()
      .sort((left, right) => right.version - left.version)[0];
    return normalizeEmailTemplateVersion(
      await this.templates.saveDraft({
        ...source,
        version: source.version + 1,
        status: "Draft",
      }),
    );
  }

  public async publish(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    this.require("PublishTemplates");
    if (!this.capabilities.canPublishTemplates) {
      throw new Error("Cấu hình môi trường hiện tại không cho phép phát hành mẫu email.");
    }
    const storedDraft = await this.templates.get(identity);
    const draft = storedDraft
      ? normalizeEmailTemplateVersion(storedDraft)
      : undefined;
    if (!draft) {
      throw new Error(
        `Không tìm thấy mẫu email ${identity.templateType} v${identity.version}.`,
      );
    }
    this.assertValidDraft(draft);
    return normalizeEmailTemplateVersion(
      await this.templates.publish(identity),
    );
  }

  public async archive(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    return normalizeEmailTemplateVersion(
      await this.templates.archive(identity),
    );
  }

  private assertValidDraft(draft: IEmailTemplateVersion): void {
    if (draft.status !== "Draft") {
      throw new Error("Chỉ có thể chỉnh sửa mẫu email ở trạng thái Bản nháp.");
    }
    const findings = [
      ...getEmailTemplateDefinitionFindings(draft),
      ...getEmailVariableFindings(draft.subject, draft.body),
    ];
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
