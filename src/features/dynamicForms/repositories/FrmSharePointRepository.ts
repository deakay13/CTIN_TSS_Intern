import { SPHttpClient } from "@microsoft/sp-http";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ListRepository from "@core/repositories/ListRepository";

type EtagItem = {
  "@odata.etag"?: string;
  __metadata?: { etag?: string };
};

export default abstract class FrmSharePointRepository
extends ListRepository {
  protected constructor(
    context: WebPartContext,
    targetSiteUrl?: string,
  ) {
    super(context, targetSiteUrl);
  }

  protected async updateItemWithEtag(
    listTitle: string,
    itemId: number,
    payload: Record<string, unknown>,
    expectedEtag?: string,
  ): Promise<void> {
    let etag = expectedEtag;
    if (!etag) {
      const current = await this.getItemById<EtagItem>(
        listTitle,
        itemId,
        { select: ["Id"] },
      );
      etag = current?.["@odata.etag"] || current?.__metadata?.etag;
    }
    if (!etag) {
      throw new Error(
        "Không thể xác minh phiên bản dữ liệu hiện tại trên SharePoint.",
      );
    }
    try {
      const response = await this.context.spHttpClient.post(
        this.buildListItemEndpoint(listTitle, itemId),
        SPHttpClient.configurations.v1,
        {
          headers: {
            Accept: "application/json;odata=nometadata",
            "Content-Type": "application/json;odata=nometadata",
            "IF-MATCH": etag,
            "X-HTTP-Method": "MERGE",
          },
          body: JSON.stringify(payload),
        },
      );
      if (response.ok) return;
      if (response.status === 412) {
        throw new Error(
          "Dữ liệu đã được người khác cập nhật. Hãy tải lại trước khi lưu.",
        );
      }
      throw new Error(
        `Không thể cập nhật dữ liệu SharePoint. Mã lỗi ${response.status}.`,
      );
    } catch (error) {
      if (error instanceof Error && (
        error.message.includes("Dữ liệu đã được người khác cập nhật") ||
        error.message.includes("Mã lỗi")
      )) {
        throw error;
      }
      const connectionError = new Error(
        "Không thể kết nối SharePoint khi cập nhật dữ liệu. Vui lòng thử lại.",
      );
      (connectionError as Error & { cause?: unknown }).cause = error;
      throw connectionError;
    }
  }
}
