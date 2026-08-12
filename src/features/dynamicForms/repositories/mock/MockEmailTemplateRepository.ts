import type {
  IEmailTemplateIdentity,
  IEmailTemplateRepository,
  IEmailTemplate,
} from "@features/dynamicForms";
import {
  isSameEmailTemplateIdentity,
} from "@features/dynamicForms/models/emailTemplate";
import type { MockFrmStore } from "./MockFrmStore";

export default class MockEmailTemplateRepository
  implements IEmailTemplateRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async list(): Promise<readonly IEmailTemplate[]> {
    return this.store.getEmailTemplates();
  }

  public async get(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate | undefined> {
    const matches = this.store.getEmailTemplates()
      .filter((item) => isSameEmailTemplateIdentity(item, identity));
    return matches.find((item) => item.status === "Published") ||
      matches.find((item) => item.status === "Draft") ||
      matches[0];
  }

  public async getById(id: number): Promise<IEmailTemplate | undefined> {
    return this.store.getEmailTemplates().find((item) => item.id === id);
  }

  public async saveDraft(
    template: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    const templates = [...this.store.getEmailTemplates()];
    const existingIndex = template.id
      ? templates.findIndex((item) => item.id === template.id)
      : -1;

    const persisted = {
      ...template,
      id: existingIndex >= 0
        ? templates[existingIndex].id
        : Math.max(0, ...templates.map((item) => item.id || 0)) + 1,
    };

    if (existingIndex >= 0) {
      templates[existingIndex] = persisted;
    } else {
      templates.push(persisted);
    }

    this.store.setEmailTemplates(templates);
    return { ...persisted };
  }

  public async setStatus(
    identity: IEmailTemplateIdentity,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate> {
    const templates = [...this.store.getEmailTemplates()];
    const target = templates.find((item) =>
      isSameEmailTemplateIdentity(item, identity),
    );

    if (!target) {
      throw new Error(
        `Không tìm thấy mẫu email ${identity.templateType}.`,
      );
    }
    const updated = templates.map((item) => {
      if (isSameEmailTemplateIdentity(item, identity)) {
        return { ...item, status };
      }
      return item;
    });

    this.store.setEmailTemplates(updated);
    const published = updated.find((item) =>
      isSameEmailTemplateIdentity(item, identity),
    );
    return published!;
  }

  public async setStatusById(
    id: number,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate> {
    const templates = [...this.store.getEmailTemplates()];
    const index = templates.findIndex((item) => item.id === id);
    if (index < 0) throw new Error(`Không tìm thấy mẫu email #${id}.`);
    templates[index] = { ...templates[index], status };
    this.store.setEmailTemplates(templates);
    return { ...templates[index] };
  }

}
