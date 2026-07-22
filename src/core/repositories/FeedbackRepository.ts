import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "./ListRepository";
import { activityLogger } from "@core/services/ActivityLogger";
import type { ISPListItem } from "@core/models";

const FEEDBACK_SITE_URL =
  "https://ctinhn.sharepoint.com/sites/cong-thong-tin-doanh-nghiep";
const FEEDBACK_LIST_TITLE = "LST_Feedbacks";

export interface IFeedbackPayload {
  content: string;
  star: number;
  files: File[];
}

export default class FeedbackRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, FEEDBACK_SITE_URL);
  }

  public async submitFeedback(payload: IFeedbackPayload): Promise<void> {
    const title =
      payload.content.trim().length > 50
        ? payload.content.trim().substring(0, 50) + "..."
        : payload.content.trim();

    const logs = activityLogger.buildLogsPayload();

    const itemData: Record<string, unknown> = {
      Title: title,
      AppName: "TSS",
      Description: payload.content,
      Star: payload.star,
      Logs: logs,
    };

    const result = await this.addItem<ISPListItem>(FEEDBACK_LIST_TITLE, itemData);
    const itemId = result?.Id ?? 0;

    if (itemId > 0 && payload.files.length > 0) {
      for (const file of payload.files) {
        const buffer = await file.arrayBuffer();
        try {
          await this.uploadAttachment(
            FEEDBACK_LIST_TITLE,
            itemId,
            file.name,
            buffer,
          );
        } catch (err) {
          console.warn(`Không thể upload file ${file.name}:`, err);
        }
      }
    }
  }
}
