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

  public async getById(
    id: number,
    signal?: AbortSignal,
  ): Promise<IEmailTemplate | undefined> {
    const item = await this.getItemById<SharePointItem>(
      this.listTitle,
      id,
      { select: EMAIL_TEMPLATE_SELECT },
      signal,
    );
    return item ? mapEmailTemplateItem(item) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplate,
  ): Promise<IEmailTemplate> {
    const payload = serializeEmailTemplate(template);
    if (template.id) {
      await this.updateItemWithEtag(this.listTitle, template.id, payload);
      return this.requireById(template.id);
    }
    const created = await this.addItem<SharePointItem>(this.listTitle, payload);
    if (!created?.Id) {
      throw new Error("SharePoint không trả về ID của mẫu email vừa tạo.");
    }
    return this.requireById(created.Id);
  }

  public async setStatus(
    identity: IEmailTemplateIdentity,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate> {
    const target = await this.requireItem(identity);
    await this.updateItemWithEtag(this.listTitle, target.Id as number, {
      Status: status,
    });
    return this.require(identity);
  }

  public async setStatusById(
    id: number,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate> {
    await this.updateItemWithEtag(this.listTitle, id, { Status: status });
    return this.requireById(id);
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
        top: 10,
      },
      signal,
    );
    const statusRank: Record<string, number> = {
      Published: 0,
      Draft: 1,
      Archived: 2,
    };
    return [...result.items].sort((left, right) =>
      (statusRank[String(left.Status)] ?? 3) -
      (statusRank[String(right.Status)] ?? 3))[0];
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

  private async requireById(id: number): Promise<IEmailTemplate> {
    const item = await this.getById(id);
    if (!item) throw new Error(`Không tìm thấy mẫu email #${id}.`);
    return item;
  }

  private get listTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.emailTemplates,
      "TSS_EMAIL_TEMPLATES_LIST_TITLE",
    );
  }
}
