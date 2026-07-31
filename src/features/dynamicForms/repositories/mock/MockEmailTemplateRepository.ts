import type {
  IEmailTemplateIdentity,
  IEmailTemplateRepository,
  IEmailTemplateVersion,
} from "@features/dynamicForms";
import {
  isSameEmailTemplateIdentity,
  isSameEmailTemplateSeries,
} from "@features/dynamicForms/models/emailTemplate";
import type { MockFrmStore } from "./MockFrmStore";

export default class MockEmailTemplateRepository
  implements IEmailTemplateRepository {
  public constructor(private readonly store: MockFrmStore) {}

  public async list(): Promise<readonly IEmailTemplateVersion[]> {
    return this.store.getEmailTemplates();
  }

  public async get(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion | undefined> {
    return this.store
      .getEmailTemplates()
      .find((item) => isSameEmailTemplateIdentity(item, identity));
  }

  public async saveDraft(
    template: IEmailTemplateVersion,
  ): Promise<IEmailTemplateVersion> {
    if (template.status !== "Draft") {
      throw new Error("Chỉ có thể lưu bản nháp cho mẫu email ở trạng thái Bản nháp.");
    }

    const templates = [...this.store.getEmailTemplates()];
    const existingIndex = templates.findIndex((item) =>
      isSameEmailTemplateIdentity(item, template),
    );

    if (existingIndex >= 0 && templates[existingIndex].status !== "Draft") {
      throw new Error(
        `Không thể ghi đè mẫu email ${template.templateType} v${template.version} đã ở trạng thái ${templates[existingIndex].status}.`,
      );
    }

    const duplicateDraft = templates.find(
      (item) =>
        isSameEmailTemplateSeries(item, template) &&
        item.status === "Draft" &&
        item.version !== template.version,
    );
    if (duplicateDraft) {
      throw new Error(
        `Mẫu email ${template.templateType} đã có một phiên bản Bản nháp.`,
      );
    }

    if (existingIndex >= 0) {
      templates[existingIndex] = { ...template };
    } else {
      templates.push({ ...template });
    }

    this.store.setEmailTemplates(templates);
    return { ...template };
  }

  public async publish(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    const templates = [...this.store.getEmailTemplates()];
    const target = templates.find((item) =>
      isSameEmailTemplateIdentity(item, identity),
    );

    if (!target) {
      throw new Error(
        `Không tìm thấy mẫu email ${identity.templateType} v${identity.version}.`,
      );
    }
    if (target.status !== "Draft") {
      throw new Error("Chỉ có thể phát hành mẫu email ở trạng thái Bản nháp.");
    }

    const updated = templates.map((item) => {
      if (
        isSameEmailTemplateSeries(item, identity) &&
        item.status === "Published"
      ) {
        return { ...item, status: "Archived" as const };
      }
      if (isSameEmailTemplateIdentity(item, identity)) {
        return { ...item, status: "Published" as const };
      }
      return item;
    });

    this.store.setEmailTemplates(updated);
    const published = updated.find((item) =>
      isSameEmailTemplateIdentity(item, identity),
    );
    return published!;
  }

  public async archive(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    const templates = [...this.store.getEmailTemplates()];
    const targetIndex = templates.findIndex((item) =>
      isSameEmailTemplateIdentity(item, identity),
    );

    if (targetIndex < 0) {
      throw new Error(
        `Không tìm thấy mẫu email ${identity.templateType} v${identity.version}.`,
      );
    }

    const archived: IEmailTemplateVersion = {
      ...templates[targetIndex],
      status: "Archived",
    };
    templates[targetIndex] = archived;
    this.store.setEmailTemplates(templates);
    return archived;
  }
}
