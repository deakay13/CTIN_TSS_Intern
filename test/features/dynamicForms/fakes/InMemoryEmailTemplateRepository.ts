import type {
  IEmailTemplateIdentity,
  IEmailTemplateRepository,
  IEmailTemplate,
} from "@features/dynamicForms";
import {
  getEmailTemplateKey,
  isSameEmailTemplateIdentity,
} from "@features/dynamicForms/models/emailTemplate";

const clone = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

export default class InMemoryEmailTemplateRepository
implements IEmailTemplateRepository {
  public constructor(private templates: IEmailTemplate[]) {}

  public async list(): Promise<readonly IEmailTemplate[]> {
    return clone(this.templates);
  }

  public async get(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate | undefined> {
    const found = this.templates.find((item) =>
      isSameEmailTemplateIdentity(item, identity));
    return found ? clone(found) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    const templateKey = getEmailTemplateKey(template);
    const index = this.templates.findIndex((item) =>
      getEmailTemplateKey(item) === templateKey);
    if (index >= 0 && this.templates[index].status !== "Draft") {
      throw new Error("Published or Archived Email Templates are immutable.");
    }
    const saved = clone(template);
    if (index >= 0) this.templates[index] = saved;
    else this.templates.push(saved);
    return clone(saved);
  }

  public async setStatus(
    identity: IEmailTemplateIdentity,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate> {
    this.require(identity);
    this.templates = this.templates.map((template) => {
      if (isSameEmailTemplateIdentity(template, identity)) {
        return { ...template, status };
      }
      return template;
    });
    return clone(this.require(identity));
  }

  private require(
    identity: IEmailTemplateIdentity,
  ): IEmailTemplate {
    const found = this.templates.find((item) =>
      isSameEmailTemplateIdentity(item, identity));
    if (!found) {
      throw new Error(
        `${identity.templateType} Email Template was not found.`,
      );
    }
    return found;
  }
}
