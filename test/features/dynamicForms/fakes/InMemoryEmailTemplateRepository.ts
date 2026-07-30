import type {
  IEmailTemplateIdentity,
  IEmailTemplateRepository,
  IEmailTemplateVersion,
} from "@features/dynamicForms";
import {
  getEmailTemplateVersionKey,
  isSameEmailTemplateIdentity,
  isSameEmailTemplateSeries,
} from "@features/dynamicForms/models/emailTemplate";

const clone = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

export default class InMemoryEmailTemplateRepository
implements IEmailTemplateRepository {
  public constructor(private templates: IEmailTemplateVersion[]) {}

  public async list(): Promise<readonly IEmailTemplateVersion[]> {
    return clone(this.templates);
  }

  public async get(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion | undefined> {
    const found = this.templates.find((item) =>
      isSameEmailTemplateIdentity(item, identity));
    return found ? clone(found) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplateVersion,
  ): Promise<IEmailTemplateVersion> {
    const duplicateDraft = this.templates.find((item) =>
      isSameEmailTemplateSeries(item, template) &&
      item.status === "Draft" &&
      item.version !== template.version);
    if (duplicateDraft) {
      throw new Error(
        `${template.templateType} already has a Draft version.`,
      );
    }
    const templateKey = getEmailTemplateVersionKey(template);
    const index = this.templates.findIndex((item) =>
      getEmailTemplateVersionKey(item) === templateKey);
    const saved = clone(template);
    if (index >= 0) this.templates[index] = saved;
    else this.templates.push(saved);
    return clone(saved);
  }

  public async publish(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    const draft = this.require(identity);
    if (draft.status !== "Draft") {
      throw new Error("Only Draft Email Templates can be published.");
    }
    this.templates = this.templates.map((template) => {
      if (isSameEmailTemplateSeries(template, identity) &&
        template.status === "Published") {
        return { ...template, status: "Archived" };
      }
      if (isSameEmailTemplateIdentity(template, identity)) {
        return { ...template, status: "Published" };
      }
      return template;
    });
    return clone(this.require(identity));
  }

  public async archive(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    const target = this.require(identity);
    target.status = "Archived";
    return clone(target);
  }

  private require(
    identity: IEmailTemplateIdentity,
  ): IEmailTemplateVersion {
    const found = this.templates.find((item) =>
      isSameEmailTemplateIdentity(item, identity));
    if (!found) {
      throw new Error(
        `${identity.templateType} Email Template v${identity.version} was not found.`,
      );
    }
    return found;
  }
}

