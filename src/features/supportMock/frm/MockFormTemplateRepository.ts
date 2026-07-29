import type { IFormTemplateRepository } from "@features/dynamicForms/contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import {
  getTemplateVersionKey,
  type IFormTemplateVersion,
} from "@features/dynamicForms/models/formTemplate";
import MockFrmStore, { cloneMockFrmValue } from "./MockFrmStore";

export default class MockFormTemplateRepository implements IFormTemplateRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async list(): Promise<readonly IFormTemplateVersion[]> {
    return cloneMockFrmValue(this.store.formTemplates);
  }

  public async get(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const template = this.store.formTemplates.find(
      (item) => item.templateCode === templateCode && item.version === version,
    );
    return template ? cloneMockFrmValue(template) : undefined;
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const duplicateDraft = this.store.formTemplates.find(
      (item) =>
        item.templateCode === template.templateCode &&
        item.status === "Draft" &&
        item.version !== template.version,
    );
    if (duplicateDraft) {
      throw new Error(`Template '${template.templateCode}' already has a Draft version.`);
    }
    const index = this.store.formTemplates.findIndex(
      (item) =>
        item.templateCode === template.templateCode &&
        item.version === template.version,
    );
    const saved = cloneMockFrmValue(template);
    if (index >= 0) this.store.formTemplates[index] = saved;
    else this.store.formTemplates.push(saved);
    return cloneMockFrmValue(saved);
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const draft = this.require(templateCode, version);
    if (draft.status !== "Draft") throw new Error("Only Draft templates can be published.");
    this.store.formTemplates = this.store.formTemplates.map((template) => {
      if (template.templateCode === templateCode && template.status === "Published") {
        return { ...template, status: "Archived" };
      }
      if (template.templateCode === templateCode && template.version === version) {
        return { ...template, status: "Published" };
      }
      return template;
    });
    return cloneMockFrmValue(this.require(templateCode, version));
  }

  public async archive(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const template = this.require(templateCode, version);
    template.status = "Archived";
    return cloneMockFrmValue(template);
  }

  public async getFields(
    templateCode: string,
    version: number,
  ): Promise<readonly IFormFieldDefinition[]> {
    return cloneMockFrmValue(
      this.store.formFields[getTemplateVersionKey(templateCode, version)] || [],
    );
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    this.require(templateCode, version);
    const saved = cloneMockFrmValue(fields) as IFormFieldDefinition[];
    this.store.formFields[getTemplateVersionKey(templateCode, version)] = saved;
    return cloneMockFrmValue(saved);
  }

  private require(templateCode: string, version: number): IFormTemplateVersion {
    const template = this.store.formTemplates.find(
      (item) => item.templateCode === templateCode && item.version === version,
    );
    if (!template) throw new Error(`Template '${templateCode}' v${version} was not found.`);
    return template;
  }
}
