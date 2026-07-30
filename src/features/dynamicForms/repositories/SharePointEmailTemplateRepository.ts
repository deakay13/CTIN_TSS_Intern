import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import {
  getEmailTemplateVersionKey,
  isSameEmailTemplateSeries,
  type IEmailTemplateIdentity,
  type IEmailTemplateVersion,
} from "../models/emailTemplate";
import {
  EMAIL_TEMPLATE_SELECT,
  FRM_LISTS,
  requireFrmListTitle,
} from "./frmSharePointSchema";
import { mapEmailTemplateItem } from "./mappers/emailTemplateMapper";
import {
  emailTemplateIdentityFilter,
  emailTemplateSeriesFilter,
} from "./queries/frmQueries";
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
  ): Promise<readonly IEmailTemplateVersion[]> {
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
  ): Promise<IEmailTemplateVersion | undefined> {
    const item = await this.findItem(identity, signal);
    return item ? mapEmailTemplateItem(item) : undefined;
  }

  public async saveDraft(
    template: IEmailTemplateVersion,
  ): Promise<IEmailTemplateVersion> {
    const identity = {
      templateType: template.templateType,
      scope: template.scope,
      version: template.version,
    };
    const existing = await this.findItem(identity);
    if (!existing) await this.assertNoOtherDraft(template);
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
  ): Promise<IEmailTemplateVersion> {
    const target = await this.requireItem(identity);
    if (target.Status !== "Draft") {
      throw new Error("Chỉ có thể phát hành mẫu email Bản nháp.");
    }
    const series = await this.getAllItems<SharePointItem>(
      this.listTitle,
      {
        select: EMAIL_TEMPLATE_SELECT,
        filter: emailTemplateSeriesFilter(
          identity.templateType,
          identity.scope,
        ),
        top: 500,
      },
    );
    const previous = series.find((item) =>
      item.Status === "Published" && item.Id !== target.Id);
    if (previous?.Id) {
      await this.updateItemWithEtag(this.listTitle, previous.Id, {
        Status: "Archived",
      });
    }
    try {
      await this.updateItemWithEtag(this.listTitle, target.Id as number, {
        Status: "Published",
      });
    } catch (error) {
      if (previous?.Id) {
        try {
          await this.updateItemWithEtag(this.listTitle, previous.Id, {
            Status: "Published",
          });
        } catch {
          throw new Error(
            "Phát hành thất bại và không thể phục hồi phiên bản trước. " +
            "Cần đối soát trạng thái trên SharePoint.",
          );
        }
      }
      throw error;
    }
    return this.require(identity);
  }

  public async archive(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    const target = await this.requireItem(identity);
    await this.updateItemWithEtag(this.listTitle, target.Id as number, {
      Status: "Archived",
    });
    return this.require(identity);
  }

  private async assertNoOtherDraft(
    template: IEmailTemplateVersion,
  ): Promise<void> {
    const series = (await this.list()).filter((item) =>
      isSameEmailTemplateSeries(item, template));
    if (series.some((item) => item.status === "Draft")) {
      throw new Error(
        `Mẫu email ${template.templateType} đã có một phiên bản Bản nháp.`,
      );
    }
    const duplicateKey = series.some((item) =>
      getEmailTemplateVersionKey(item) ===
        getEmailTemplateVersionKey(template));
    if (duplicateKey) {
      throw new Error("Định danh phiên bản mẫu email đã tồn tại.");
    }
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
        `Không tìm thấy mẫu email ${identity.templateType} ` +
        `v${identity.version}.`,
      );
    }
    return item;
  }

  private async require(
    identity: IEmailTemplateIdentity,
  ): Promise<IEmailTemplateVersion> {
    return mapEmailTemplateItem(await this.requireItem(identity));
  }

  private get listTitle(): string {
    return requireFrmListTitle(
      FRM_LISTS.emailTemplates,
      "TSS_EMAIL_TEMPLATES_LIST_TITLE",
    );
  }
}
