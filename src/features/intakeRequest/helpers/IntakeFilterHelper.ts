import type { IIntakeFilter, IIntakeRequest } from "../models/IIntakeRequest";
import { hasCreatedTicket, isActionableIntake } from "./intakeStatus";

export class IntakeFilterHelper {
  public static filterList(list: readonly IIntakeRequest[], filter?: IIntakeFilter): readonly IIntakeRequest[] {
    if (!filter) return list;
    return list.filter((item) => {
      if (filter.id && item.id !== filter.id) {
        return false;
      }
      if (filter.level && filter.level !== "All" && item.level !== filter.level) {
        return false;
      }
      if (filter.source && filter.source !== "All" && item.source !== filter.source && item.sourceType !== filter.source) {
        return false;
      }
      if (filter.status && filter.status !== "All") {
        const itemStatus = String(item.status || "").trim();
        if (filter.status === "ConfirmedPending") {
          if (!isActionableIntake(item)) return false;
        } else if (filter.status === "TicketCreated") {
          if (!hasCreatedTicket(item)) return false;
        } else if (filter.status === "Unreplied") {
          if (!hasCreatedTicket(item) || item.isReplied) return false;
        } else if (filter.status === "ExcludedSender") {
          if (!isActionableIntake(item) || !item.emailExclusionMatch) return false;
        } else if (filter.status === "NeedsReview") {
          // INT-EMAIL-02: match the exact SharePoint Choice value "NeedsReview"
          if (!/^needsreview$/i.test(itemStatus)) return false;
        } else if (filter.status === "InReview") {
          if (!/inreview|in_review|processing|acknowledged|đang xem xét|đang xử lý/i.test(itemStatus)) return false;
        } else if (filter.status === "Confirmed") {
          if (!/confirmed|confirm|converted|ticket|confirmticket/i.test(itemStatus)) return false;
        } else if (filter.status === "Rejected") {
          if (!/reject|từ chối/i.test(itemStatus)) return false;
        } else if (filter.status === "Duplicate") {
          if (!/duplicate|trùng lặp/i.test(itemStatus)) return false;
        } else if (filter.status === "New") {
          if (!/new|mới/i.test(itemStatus)) return false;
        } else if (itemStatus !== filter.status) {
          return false;
        }
      }

      if (filter.fromDate) {
        const itemTime = new Date(item.receivedAt).getTime();
        const fromTime = new Date(filter.fromDate).getTime();
        if (!isNaN(itemTime) && !isNaN(fromTime) && itemTime < fromTime) {
          return false;
        }
      }
      if (filter.toDate) {
        const itemTime = new Date(item.receivedAt).getTime();
        const toDate = new Date(filter.toDate);
        toDate.setHours(23, 59, 59, 999);
        const toTime = toDate.getTime();
        if (!isNaN(itemTime) && !isNaN(toTime) && itemTime > toTime) {
          return false;
        }
      }
      if (filter.keyword && filter.keyword.trim()) {
        const kw = filter.keyword.trim().toLowerCase();
        const matchesSubject = item.subject.toLowerCase().includes(kw);
        const matchesContent = (item.bodyOriginal || item.content || "").toLowerCase().includes(kw);
        const matchesSender = item.senderName.toLowerCase().includes(kw) || item.senderEmail.toLowerCase().includes(kw);
        const matchesCode = (item.intakeCode || item.requestNumber || "").toLowerCase().includes(kw);
        if (!matchesSubject && !matchesContent && !matchesSender && !matchesCode) {
          return false;
        }
      }
      return true;
    });
  }
}
