import type {
  IFormFieldDefinition,
  IFormTemplateRepository,
  IFormTemplateRevision,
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

  public async listVersions(itemId: number): Promise<readonly IFormTemplateRevision[]> {
    const template = this.store.getTemplates().find((item) => item.id === itemId);
    if (!template) return [];
    const revisionLabel = template.revisionLabel || "1.0";
    return [{
      versionId: this.getTechnicalRevision(revisionLabel) * 512,
      revisionLabel,
      created: "2026-01-01T00:00:00.000Z",
      isCurrentVersion: true,
      template: { ...template, revisionLabel },
    }];
  }

  public async get(
    templateCode: string,
    _version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    return this.store.getTemplates().find(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode,
    );
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(template.templateCode);
    const templates = [...this.store.getTemplates()];
    const existingIndex = templates.findIndex(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode,
    );
    if (existingIndex >= 0 && templates[existingIndex].status !== "Draft") {
      throw new Error("Chỉ biểu mẫu ở trạng thái Bản nháp mới được phép chỉnh sửa.");
    }
    const saved: IFormTemplateVersion = {
      ...template,
      templateCode: normalizedCode,
      id: existingIndex >= 0 ? templates[existingIndex].id : templates.length + 1,
      version: existingIndex >= 0 ? templates[existingIndex].version : 0,
      revisionLabel: existingIndex >= 0
        ? `${this.getTechnicalRevision(templates[existingIndex].revisionLabel) + 1}.0`
        : "1.0",
    };
    if (existingIndex >= 0) templates[existingIndex] = saved;
    else templates.push(saved);
    this.store.setTemplates(templates);
    return saved;
  }

  public async setStatus(
    templateCode: string,
    _version: number,
    status: IFormTemplateVersion["status"],
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const templates = [...this.store.getTemplates()];
    const targetIndex = templates.findIndex(
      (item) => normalizeTemplateCode(item.templateCode) === normalizedCode,
    );
    if (targetIndex < 0) {
      throw new Error(`Không tìm thấy biểu mẫu '${templateCode}'.`);
    }
    const current = templates[targetIndex];
    if (current.status === status) return current;
    const updated: IFormTemplateVersion = {
      ...current,
      status,
      version: status === "Published" ? current.version + 1 : current.version,
      revisionLabel: `${this.getTechnicalRevision(current.revisionLabel) + 1}.0`,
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
    return this.store.setFields(templateCode, version, fields);
  }

  private getTechnicalRevision(revisionLabel?: string): number {
    const value = Number((revisionLabel || "0.0").split(".")[0]);
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }
}
