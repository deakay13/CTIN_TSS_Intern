import type {
  IFormFieldDefinition,
  IFormTemplateRepository,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import {
  normalizeTemplateCode,
} from "@features/dynamicForms/services/policies/templateVersionPolicy";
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
    return this.store
      .getTemplates()
      .filter(
        (item) => normalizeTemplateCode(item.templateCode) === normalizedCode,
      );
  }

  public async get(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    return this.store
      .getTemplates()
      .find(
        (item) =>
          normalizeTemplateCode(item.templateCode) === normalizedCode &&
          item.version === version,
      );
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(template.templateCode);
    if (template.status !== "Draft") {
      throw new Error("Chỉ có thể lưu bản nháp cho mẫu biểu mẫu ở trạng thái Bản nháp.");
    }

    const templates = [...this.store.getTemplates()];
    const existingIndex = templates.findIndex(
      (item) =>
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.version === template.version,
    );

    if (existingIndex >= 0 && templates[existingIndex].status !== "Draft") {
      throw new Error(
        `Không thể ghi đè phiên bản '${template.templateCode}' v${template.version} đã ở trạng thái ${templates[existingIndex].status}.`,
      );
    }

    const duplicateDraft = templates.find(
      (item) =>
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.status === "Draft" &&
        item.version !== template.version,
    );
    if (duplicateDraft) {
      throw new Error(
        `Mẫu biểu mẫu '${template.templateCode}' đã có một phiên bản Bản nháp.`,
      );
    }

    const saved: IFormTemplateVersion = {
      ...template,
      templateCode: normalizedCode,
    };

    if (existingIndex >= 0) {
      templates[existingIndex] = saved;
    } else {
      templates.push(saved);
    }

    this.store.setTemplates(templates);
    return saved;
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const templates = [...this.store.getTemplates()];
    const target = templates.find(
      (item) =>
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.version === version,
    );

    if (!target) {
      throw new Error(`Không tìm thấy mẫu biểu mẫu '${templateCode}' v${version}.`);
    }
    if (target.status !== "Draft") {
      throw new Error("Chỉ có thể phát hành mẫu biểu mẫu ở trạng thái Bản nháp.");
    }

    const updated = templates.map((item) => {
      if (
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.status === "Published"
      ) {
        return { ...item, status: "Archived" as const };
      }
      if (
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.version === version
      ) {
        return { ...item, status: "Published" as const };
      }
      return item;
    });

    this.store.setTemplates(updated);
    const published = updated.find(
      (item) =>
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.version === version,
    );
    return published!;
  }

  public async archive(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const templates = [...this.store.getTemplates()];
    const targetIndex = templates.findIndex(
      (item) =>
        normalizeTemplateCode(item.templateCode) === normalizedCode &&
        item.version === version,
    );

    if (targetIndex < 0) {
      throw new Error(`Không tìm thấy mẫu biểu mẫu '${templateCode}' v${version}.`);
    }

    const archived: IFormTemplateVersion = {
      ...templates[targetIndex],
      status: "Archived",
    };
    templates[targetIndex] = archived;
    this.store.setTemplates(templates);
    return archived;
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
    const template = this.store
      .getTemplates()
      .find(
        (item) =>
          normalizeTemplateCode(item.templateCode) === normalizedCode &&
          item.version === version,
      );

    if (!template) {
      throw new Error(`Không tìm thấy mẫu biểu mẫu '${templateCode}' v${version}.`);
    }
    if (template.status !== "Draft") {
      throw new Error(
        `Không thể lưu cấu hình trường cho phiên bản ở trạng thái ${template.status}.`,
      );
    }

    return this.store.setFields(templateCode, version, fields);
  }
}
