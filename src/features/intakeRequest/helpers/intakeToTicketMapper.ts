import type { IIntakeRequest } from "../models/IIntakeRequest";
import type { ITicketFormValues } from "../../tickets/viewmodels/useTicketFormVM";
import type { IAttachmentItem } from "../../tickets/components/TicketForm/TicketAttachmentField";

function stripHtml(html: string): string {
  if (!html) return "";
  if (!/<[a-z][\s\S]*>/i.test(html)) return html; // Fast path for non-HTML
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return doc.body.textContent || html;
  } catch (e) {
    // Fallback if DOMParser fails
    return html.replace(/<[^>]*>?/gm, '');
  }
}

function toOptionalNumber(val: string | number | undefined | null): number | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  const num = Number(val);
  return isNaN(num) ? undefined : num;
}

const REQUEST_TYPE_TO_TICKET_TYPE: Readonly<Record<string, string>> = Object.freeze({
  BugReport: "Incident",
  FeatureRequest: "Service Request",
  Consultation: "Service Request",
});

export function mapIntakeToTicketForm(intake: IIntakeRequest): Partial<ITicketFormValues> {
  const attachments: IAttachmentItem[] = [];

  if (intake.attachments && intake.attachments.length > 0) {
    intake.attachments.forEach((att) => {
      // Use imageUrl if available, otherwise fileUrl
      const url = att.imageUrl || att.fileUrl;
      if (!url) return;

      // Extract filename from URL, or use a default name
      let name = "Tài liệu đính kèm";
      try {
        const urlObj = new URL(url);
        const pathname = urlObj.pathname;
        const segments = pathname.split("/");
        const lastSegment = segments[segments.length - 1];
        if (lastSegment) {
          name = decodeURIComponent(lastSegment);
        }
      } catch (e) {
        // Ignore invalid URL parse error
      }

      attachments.push({
        id: `intake_att_${att.id}`,
        name: name,
        size: att.fileSize || 0,
        linkUrl: url,
        status: "ready",
      });
    });
  }

  return {
    summary: intake.subject,
    description: stripHtml(intake.bodyOriginal || intake.content || ""),
    requesterName: intake.senderName,
    requesterEmail: intake.senderEmail,
    source: intake.source,
    severityId: toOptionalNumber(intake.severityId),
    customerId: intake.suggestedCustomerRawId,
    supportProjectId: intake.suggestedProjectRawId,
    deviceId: intake.suggestedDeviceRawId,
    ticketType: intake.ticketType || (intake.requestType ? REQUEST_TYPE_TO_TICKET_TYPE[intake.requestType] : undefined),
    serial: intake.suggestedSerial || "",
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}
