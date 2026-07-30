import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type {
  EmailTemplateType,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
import { normalizeEmailTemplateVersion } from "../models/emailTemplate";
import { getEmailVariableFindings } from "./policies/emailVariablePolicy";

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
    if (!Number.isInteger(draft.version) || draft.version < 1) {
      throw new Error("Phiên bản mẫu email phải là một số nguyên dương.");
    }
    if (!Number.isInteger(draft.priority) || (draft.priority ?? -1) < 0) {
      throw new Error("Độ ưu tiên mẫu email phải là số nguyên lớn hơn hoặc bằng 0.");
    }
    if (draft.scope?.type === "Default" && draft.scope.valueKey?.trim()) {
      throw new Error("Phạm vi Mặc định không được có ScopeValueKey.");
    }
    if (draft.scope?.type !== "Default" && !draft.scope?.valueKey?.trim()) {
      throw new Error(`Phạm vi ${draft.scope?.type} yêu cầu ScopeValueKey.`);
    }
    if (!draft.subject.trim()) throw new Error("Tiêu đề email là bắt buộc.");
    if (!draft.body.trim()) throw new Error("Nội dung email là bắt buộc.");
    const findings = getEmailVariableFindings(draft.subject, draft.body);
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
