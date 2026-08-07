import type { IIntakeRequest } from "../models/IIntakeRequest";
import type { ITicketFormValues } from "../../tickets/viewmodels/useTicketFormVM";
import type { IAttachmentItem } from "../../tickets/components/TicketForm/TicketAttachmentField";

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
    description: intake.bodyOriginal,
    requesterName: intake.senderName,
    requesterEmail: intake.senderEmail,
    source: intake.source,
    severityId: typeof intake.severityId === "number" ? intake.severityId : undefined,
    customerId: typeof intake.suggestedCustomerId === "number" ? intake.suggestedCustomerId : undefined,
    supportProjectId: typeof intake.suggestedProjectId === "number" ? intake.suggestedProjectId : undefined,
    serial: intake.suggestedSerial || "",
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}
