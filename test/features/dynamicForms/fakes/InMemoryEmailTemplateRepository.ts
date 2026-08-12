import type {
  IEmailTemplateIdentity,
  IEmailTemplateRepository,
  IEmailTemplate,
} from "@features/dynamicForms";
import { isSameEmailTemplateIdentity } from "@features/dynamicForms/models/emailTemplate";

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
    const matches = this.templates.filter((item) =>
      isSameEmailTemplateIdentity(item, identity));
    const found = matches.find((item) => item.status === "Published") ||
      matches.find((item) => item.status === "Draft") ||
      matches[0];
    return found ? clone(found) : undefined;
  }

  public async getById(id: number): Promise<IEmailTemplate | undefined> {
    const found = this.templates.find((item) => item.id === id);
    return found ? clone(found) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    const index = template.id
      ? this.templates.findIndex((item) => item.id === template.id)
      : -1;
    if (index >= 0 && this.templates[index].status !== "Draft") {
      throw new Error("Published or Archived Email Templates are immutable.");
    }
    const saved = clone({
      ...template,
      id: template.id || Math.max(0, ...this.templates.map((item) => item.id || 0)) + 1,
    });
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

  public async setStatusById(
    id: number,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate> {
    const index = this.templates.findIndex((item) => item.id === id);
    if (index < 0) throw new Error(`#${id} Email Template was not found.`);
    this.templates[index] = { ...this.templates[index], status };
    return clone(this.templates[index]);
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
