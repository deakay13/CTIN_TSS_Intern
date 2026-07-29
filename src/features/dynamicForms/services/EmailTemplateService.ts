import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type {
  EmailTemplateType,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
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
    return this.templates.list(signal);
  }

  public async saveDraft(
    draft: IEmailTemplateVersion,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    this.assertValidDraft(draft);
    return this.templates.saveDraft(draft);
  }

  public async createNextDraft(
    templateType: EmailTemplateType,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    const versions = (await this.templates.list())
      .filter((template) => template.templateType === templateType);
    if (!versions.length) {
      throw new Error(`${templateType} Email Template was not found.`);
    }
    if (versions.some((template) => template.status === "Draft")) {
      throw new Error(`${templateType} already has a Draft version.`);
    }
    const source = versions
      .slice()
      .sort((left, right) => right.version - left.version)[0];
    return this.templates.saveDraft({
      ...source,
      version: source.version + 1,
      status: "Draft",
    });
  }

  public async publish(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion> {
    this.require("PublishTemplates");
    const draft = await this.templates.get(templateType, version);
    if (!draft) {
      throw new Error(
        `${templateType} Email Template v${version} was not found.`,
      );
    }
    this.assertValidDraft(draft);
    return this.templates.publish(templateType, version);
  }

  public archive(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion> {
    this.require("ManageTemplates");
    return this.templates.archive(templateType, version);
  }

  private assertValidDraft(draft: IEmailTemplateVersion): void {
    if (draft.status !== "Draft") {
      throw new Error("Only Draft Email Templates can be edited.");
    }
    if (!Number.isInteger(draft.version) || draft.version < 1) {
      throw new Error("Email Template version must be a positive integer.");
    }
    if (!draft.subject.trim()) throw new Error("Email subject is required.");
    if (!draft.body.trim()) throw new Error("Email body is required.");
    const findings = getEmailVariableFindings(draft.subject, draft.body);
    if (findings.length) throw new Error(findings.join(" "));
  }

  private require(
    permission: Parameters<IFrmAuthorizationPort["can"]>[0],
  ): void {
    if (!this.authorization.can(permission)) {
      throw new Error(`Permission '${permission}' is required.`);
    }
  }
}
