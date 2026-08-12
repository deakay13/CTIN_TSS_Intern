import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { ActionButton } from "@core/ui/buttons";

import type { ITicketEvent } from "../../models/ITicketEvent";
import type { ITicketStoredFormResponse, TicketDynamicFormValue } from "../../contracts/ITicketDependencyGateways";
import styles from "./TicketTimeline.module.scss";

const EVENT_LABELS: Readonly<Record<string, string>> = {
  Created: "Đã khởi tạo",
  Triaged: "Đã phân loại",
  Assigned: "Đã phân công",
  StatusChanged: "Đã đổi trạng thái",
  Escalated: "Đã chuyển cấp",
  Resolved: "Đã hoàn tất xử lý",
  Closed: "Đã đóng phiếu",
  Cancelled: "Đã hủy phiếu",
};

const eventLabel = (event: ITicketEvent): string => {
  const content = event.changes.content;
  if (event.type === "StatusChanged" && typeof content === "string" && /^Created by\s+/i.test(content)) {
    return EVENT_LABELS.Created;
  }
  return EVENT_LABELS[event.type] || event.type;
};

const CHANGE_LABELS: Readonly<Record<string, string>> = {
  content: "Nội dung",
  durationMinutes: "Thời lượng (phút)",
};

const localizeActivityContent = (value: string): string => value
  .replace(/^Created by\s+/i, "Đã tạo bởi ")
  .replace(/^Assigned? by\s+/i, "Đã phân công bởi ")
  .replace(/^Status(?: changed)? by\s+/i, "Đã đổi trạng thái bởi ")
  .replace(/^Triaged\s*:\s*/i, "Đã phân loại: ")
  .replace(/\bSeverity\s+/gi, "Mức độ ")
  .replace(/\bTechnology\s+/gi, "Công nghệ ")
  .replace(/\bType\s+/gi, "Loại phiếu ");

const formatChangeValue = (key: string, value: string | number | boolean): string =>
  key === "content" && typeof value === "string" ? localizeActivityContent(value) : String(value);

export interface ITicketTimelineProps {
  events: readonly ITicketEvent[];
  formResponseId?: number;
  formResponse?: ITicketStoredFormResponse;
  formResponseError?: string;
  onRetryFormResponse?(): void;
}

const eventDetail = (event: ITicketEvent): string | undefined => {
  const values = Object.entries(event.changes)
    .filter(([, value]) => typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    .slice(0, 3)
    .map(([key, value]) => `${CHANGE_LABELS[key] || key}: ${formatChangeValue(key, value as string | number | boolean)}`);
  return values.length > 0 ? values.join(" · ") : undefined;
};

export const TicketTimeline: React.FC<ITicketTimelineProps> = ({
  events,
  formResponseId,
  formResponse,
  formResponseError,
  onRetryFormResponse,
}) => (
  <>
  <section className={styles.section} aria-labelledby="ticket-activity-title">
    <header><div><span className={styles.eyebrow}>LỊCH SỬ HOẠT ĐỘNG</span><h2 id="ticket-activity-title">Hoạt động phiếu yêu cầu</h2></div><span>{events.length} hoạt động</span></header>
    {events.length === 0 ? (
      <p className={styles.empty}>Chưa có hoạt động được ghi nhận.</p>
    ) : (
      <ol className={styles.timeline}>
        {events.map((event, index) => (
          <li key={`${event.ticketId}-${event.type}-${event.occurredAt.toISOString()}-${index}`}>
            <span className={styles.dot}><Icon aria-hidden="true" iconName="CircleFill" /></span>
            <div><strong>{eventLabel(event)}</strong><span>{event.actor.displayName}</span>{eventDetail(event) && <p>{eventDetail(event)}</p>}<time dateTime={event.occurredAt.toISOString()}>{event.occurredAt.toLocaleString("vi-VN")}</time></div>
          </li>
        ))}
      </ol>
    )}
  </section>
  {formResponseId && (
    <section className={styles.section} aria-labelledby="ticket-form-response-title">
      <header>
        <div><span className={styles.eyebrow}>PHẢN HỒI BIỂU MẪU</span><h2 id="ticket-form-response-title">Biểu mẫu lịch sử</h2></div>
        <span>Phản hồi #{formResponseId}</span>
      </header>
      {formResponseError ? (
        <div className={styles.responseError} role="alert">
          <span>{formResponseError}</span>
          {onRetryFormResponse && <ActionButton iconName="Sync" label="Thử lại" onClick={onRetryFormResponse} size="small" variant="ghost" />}
        </div>
      ) : !formResponse ? (
        <p className={styles.empty}>Không tìm thấy bản lưu biểu mẫu đã liên kết.</p>
      ) : (
        <div className={styles.responseSnapshot}>
          <div className={styles.responseMeta}>
            <strong>{formResponse.templateCode} · bản phát hành {formResponse.version}</strong>
            {formResponse.submittedAt && <time dateTime={formResponse.submittedAt}>{new Date(formResponse.submittedAt).toLocaleString("vi-VN")}</time>}
          </div>
          {formResponse.responseSummary && <p>{formResponse.responseSummary}</p>}
          <dl className={styles.responseFields}>
            {(formResponse.fields || []).map((field) => (
              <div key={field.fieldCode}>
                <dt>{field.label}</dt>
                <dd>{formatFormValue(formResponse.answers?.[field.fieldCode])}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  )}
  </>
);

function formatFormValue(value: TicketDynamicFormValue | undefined): string {
  if (Array.isArray(value)) return value.join(", ");
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  return String(value);
}
