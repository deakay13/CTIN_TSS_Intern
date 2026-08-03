import type {
  IFormFieldDefinition,
  IFormTemplateRepository,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import { normalizeTemplateCode } from "@features/dynamicForms/services/policies/templateVersionPolicy";
import type { MockFrmStore } from "./MockFrmStore";

export default class MockFormTemplateRepository
  implements IFormTemplateRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async list(): Promise<readonly IFormTemplateVersion[]> {
    return this.store.getTemplates();
  }

  public async listByTemplateCode(
    templateCode: string,
  ): Promise<readonly IFormTemplateVersion[]> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    return this.store.getTemplates().filter(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode,
    );
  }

  public async get(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    return this.store.getTemplates().find(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode
        && item.version === version,
    );
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(template.templateCode);
    const templates = [...this.store.getTemplates()];
    const existingIndex = templates.findIndex(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode
        && item.version === template.version,
    );
    const saved: IFormTemplateVersion = {
      ...template,
      templateCode: normalizedCode,
    };
    if (existingIndex >= 0) templates[existingIndex] = saved;
    else templates.push(saved);
    this.store.setTemplates(templates);
    return saved;
  }

  public async setStatus(
    templateCode: string,
    version: number,
    status: IFormTemplateVersion["status"],
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const templates = [...this.store.getTemplates()];
    const targetIndex = templates.findIndex(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode
        && item.version === version,
    );
    if (targetIndex < 0) {
      throw new Error(`Không tìm thấy mẫu biểu mẫu '${templateCode}' v${version}.`);
    }
    const updated: IFormTemplateVersion = {
      ...templates[targetIndex],
      status,
    };
    templates[targetIndex] = updated;
    this.store.setTemplates(templates);
    return updated;
  }

  public async getFields(
    templateCode: string,
    version: number,
  ): Promise<readonly IFormFieldDefinition[]> {
    return this.store.getFields(templateCode, version);
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    return this.store.setFields(templateCode, version, fields);
  }
}
