import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { ActionButton } from "@core/ui/buttons";

import type { ITicketEvent } from "../../models/ITicketEvent";
import type { ITicketStoredFormResponse, TicketDynamicFormValue } from "../../contracts/ITicketDependencyGateways";
import styles from "./TicketTimeline.module.scss";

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
    .map(([key, value]) => `${key}: ${String(value)}`);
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
    <header><div><span className={styles.eyebrow}>ACTIVITY TIMELINE</span><h2 id="ticket-activity-title">Hoạt động Ticket</h2></div><span>{events.length} hoạt động</span></header>
    {events.length === 0 ? (
      <p className={styles.empty}>Chưa có hoạt động được ghi nhận.</p>
    ) : (
      <ol className={styles.timeline}>
        {events.map((event, index) => (
          <li key={`${event.ticketId}-${event.type}-${event.occurredAt.toISOString()}-${index}`}>
            <span className={styles.dot}><Icon aria-hidden="true" iconName="CircleFill" /></span>
            <div><strong>{event.type}</strong><span>{event.actor.displayName}</span>{eventDetail(event) && <p>{eventDetail(event)}</p>}<time dateTime={event.occurredAt.toISOString()}>{event.occurredAt.toLocaleString("vi-VN")}</time></div>
          </li>
        ))}
      </ol>
    )}
  </section>
  {formResponseId && (
    <section className={styles.section} aria-labelledby="ticket-form-response-title">
      <header>
        <div><span className={styles.eyebrow}>FORM RESPONSE</span><h2 id="ticket-form-response-title">Biểu mẫu lịch sử</h2></div>
        <span>Response #{formResponseId}</span>
      </header>
      {formResponseError ? (
        <div className={styles.responseError} role="alert">
          <span>{formResponseError}</span>
          {onRetryFormResponse && <ActionButton iconName="Sync" label="Thử lại" onClick={onRetryFormResponse} size="small" variant="ghost" />}
        </div>
      ) : !formResponse ? (
        <p className={styles.empty}>Không tìm thấy snapshot schemaVersion 2 của biểu mẫu đã liên kết.</p>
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
