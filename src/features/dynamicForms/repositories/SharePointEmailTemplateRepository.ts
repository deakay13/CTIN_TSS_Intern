import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type {
  IEmailTemplateIdentity,
  IEmailTemplate,
} from "../models/emailTemplate";
import {
  EMAIL_TEMPLATE_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapEmailTemplateItem } from "./mappers/emailTemplateMapper";
import { emailTemplateIdentityFilter } from "./queries/frmQueries";
import { serializeEmailTemplate } from "./serializers/emailTemplateSerializer";
import FrmSharePointRepository from "./FrmSharePointRepository";

type SharePointItem = Record<string, unknown> & { Id?: number };

export default class SharePointEmailTemplateRepository
extends FrmSharePointRepository
implements IEmailTemplateRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(
    signal?: AbortSignal,
  ): Promise<readonly IEmailTemplate[]> {
    const items = await this.getAllItems<SharePointItem>(
      this.listTitle,
      { select: EMAIL_TEMPLATE_SELECT, top: 500 },
      signal,
    );
    return items.map(mapEmailTemplateItem);
  }

  public async get(
    identity: IEmailTemplateIdentity,
    signal?: AbortSignal,
  ): Promise<IEmailTemplate | undefined> {
    const item = await this.findItem(identity, signal);
    return item ? mapEmailTemplateItem(item) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    const identity = {
      templateType: template.templateType,
      scope: template.scope,
    };
    const existing = await this.findItem(identity);
    if (existing && existing.Status !== "Draft") {
      throw new Error("Không thể ghi đè mẫu email đã phát hành hoặc lưu trữ.");
    }
    const payload = serializeEmailTemplate(template);
    if (existing?.Id) {
      await this.updateItemWithEtag(this.listTitle, existing.Id, payload);
    } else {
      await this.addItem(this.listTitle, payload);
    }
    return this.require(identity);
  }

  public async publish(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    const target = await this.requireItem(identity);
    if (target.Status !== "Draft") {
      throw new Error("Chỉ có thể phát hành mẫu email Bản nháp.");
    }
    await this.updateItemWithEtag(this.listTitle, target.Id as number, {
      Status: "Published",
    });
    return this.require(identity);
  }

  public async archive(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    const target = await this.requireItem(identity);
    if (target.Status !== "Published") {
      throw new Error("Chỉ có thể lưu trữ mẫu email đã phát hành.");
    }
    await this.updateItemWithEtag(this.listTitle, target.Id as number, {
      Status: "Archived",
    });
    return this.require(identity);
  }

  private async findItem(
    identity: IEmailTemplateIdentity,
    signal?: AbortSignal,
  ): Promise<SharePointItem | undefined> {
    const result = await this.getItems<SharePointItem>(
      this.listTitle,
      {
        select: EMAIL_TEMPLATE_SELECT,
        filter: emailTemplateIdentityFilter(identity),
        top: 2,
      },
      signal,
    );
    if (result.items.length > 1) {
      throw new Error("Dữ liệu mẫu email bị trùng định danh.");
    }
    return result.items[0];
  }

  private async requireItem(
    identity: IEmailTemplateIdentity,
  ): Promise<SharePointItem> {
    const item = await this.findItem(identity);
    if (!item?.Id) {
      throw new Error(
        `Không tìm thấy mẫu email ${identity.templateType}.`,
      );
    }
    return item;
  }

  private async require(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplate> {
    return mapEmailTemplateItem(await this.requireItem(identity));
  }

  private get listTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.emailTemplates,
      "TSS_EMAIL_TEMPLATES_LIST_TITLE",
    );
  }
}
