import type { IEmailTemplateRepository } from "@features/dynamicForms/contracts/IEmailTemplateRepository";
import type {
  EmailTemplateType,
  IEmailTemplateVersion,
} from "@features/dynamicForms/models/emailTemplate";
import MockFrmStore, { cloneMockFrmValue } from "./MockFrmStore";

export default class MockEmailTemplateRepository implements IEmailTemplateRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async list(): Promise<readonly IEmailTemplateVersion[]> {
    return cloneMockFrmValue(this.store.emailTemplates);
  }

  public async get(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion | undefined> {
    const template = this.store.emailTemplates.find(
      (item) => item.templateType === templateType && item.version === version,
    );
    return template ? cloneMockFrmValue(template) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplateVersion,
  ): Promise<IEmailTemplateVersion> {
    const duplicateDraft = this.store.emailTemplates.find(
      (item) =>
        item.templateType === template.templateType &&
        item.status === "Draft" &&
        item.version !== template.version,
    );
    if (duplicateDraft) {
      throw new Error(`${template.templateType} already has a Draft version.`);
    }

    const index = this.store.emailTemplates.findIndex(
      (item) =>
        item.templateType === template.templateType &&
        item.version === template.version,
    );
    const saved = cloneMockFrmValue(template);
    if (index >= 0) this.store.emailTemplates[index] = saved;
    else this.store.emailTemplates.push(saved);
    return cloneMockFrmValue(saved);
  }

  public async publish(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion> {
    const draft = this.require(templateType, version);
    if (draft.status !== "Draft") {
      throw new Error("Only Draft Email Templates can be published.");
    }
    this.store.emailTemplates = this.store.emailTemplates.map((template) => {
      if (template.templateType === templateType && template.status === "Published") {
        return { ...template, status: "Archived" };
      }
      if (template.templateType === templateType && template.version === version) {
        return { ...template, status: "Published" };
      }
      return template;
    });
    return cloneMockFrmValue(this.require(templateType, version));
  }

  public async archive(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion> {
    const template = this.require(templateType, version);
    template.status = "Archived";
    return cloneMockFrmValue(template);
  }

  private require(
    templateType: EmailTemplateType,
    version: number,
  ): IEmailTemplateVersion {
    const template = this.store.emailTemplates.find(
      (item) => item.templateType === templateType && item.version === version,
    );
    if (!template) throw new Error(`${templateType} Email Template v${version} was not found.`);
    return template;
  }
}
