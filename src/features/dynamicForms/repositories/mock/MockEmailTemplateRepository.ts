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
    return this.store
      .getEmailTemplates()
      .find((item) => isSameEmailTemplateIdentity(item, identity));
  }

  public async saveDraft(
    template: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    const templates = [...this.store.getEmailTemplates()];
    const existingIndex = templates.findIndex((item) =>
      isSameEmailTemplateIdentity(item, template),
    );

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

}
