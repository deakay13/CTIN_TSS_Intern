import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type {
  EmailTemplateType,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
import { normalizeEmailTemplateVersion } from "../models/emailTemplate";
import { getEmailVariableFindings } from "./policies/emailVariablePolicy";
import { getEmailTemplateDefinitionFindings } from "./policies/emailTemplateValidationPolicy";

export default class EmailTemplateService {
  public constructor(
    private readonly templates: IEmailTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
  ) {}

  public async list(
    signal?: AbortSignal,
  ): Promise<readonly IEmailTemplateVersion[]> {
    this.require("ViewTemplates");
    return (await this.templates.list(signal)).map(normalizeEmailTemplateVersion);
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
    templateType: EmailTemplateType,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    const versions = (await this.templates.list())
      .map(normalizeEmailTemplateVersion)
      .filter((template) => template.templateType === templateType);
    if (!versions.length) {
      throw new Error(`Không tìm thấy mẫu email ${templateType}.`);
    }
    if (versions.some((template) => template.status === "Draft")) {
      throw new Error(`Mẫu email ${templateType} đã có một phiên bản Bản nháp.`);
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
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion> {
    this.require("PublishTemplates");
    const storedDraft = await this.templates.get(templateType, version);
    const draft = storedDraft
      ? normalizeEmailTemplateVersion(storedDraft)
      : undefined;
    if (!draft) {
      throw new Error(
        `Không tìm thấy mẫu email ${templateType} v${version}.`,
      );
    }
    this.assertValidDraft(draft);
    return normalizeEmailTemplateVersion(
      await this.templates.publish(templateType, version),
    );
  }

  public async archive(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    return normalizeEmailTemplateVersion(
      await this.templates.archive(templateType, version),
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
