import * as React from "react";
import { Icon } from "@fluentui/react";
import type { IFrmTicketSample } from "../contracts/ITicketSampleQueryPort";
import styles from "./DynamicForms.module.scss";

export interface ITicketSampleContextProps {
  sample: IFrmTicketSample;
  heading?: string;
}

export const TicketSampleContext: React.FC<ITicketSampleContextProps> = ({
  sample,
  heading = "Context Ticket ",
}) => (
  <section className={styles.ticketContextCard} aria-labelledby="frm-ticket-context-title">
    <div className={styles.ticketContextHeader}>
      <div>
        <span className={styles.ticketContextEyebrow}>DỮ LIỆU TICKET </span>
        <h2 id="frm-ticket-context-title" className={styles.ticketContextTitle}>
          <Icon iconName="Ticket" />
          {heading}
        </h2>
        <p className={styles.ticketContextSubject}>
          <strong>{sample.ticketCode}</strong>
          <span aria-hidden="true"> · </span>
          {sample.subject}
        </p>
      </div>
      <span className={styles.liveDataBadge}>
        <Icon iconName="Database" /> SharePoint
      </span>
    </div>
    <dl className={styles.ticketContextGrid}>
      <div className={styles.ticketContextItem}>
        <dt>Customer</dt>
        <dd>{sample.customerLabel || sample.customerKey || "Chưa có"}</dd>
      </div>
      <div className={styles.ticketContextItem}>
        <dt>Project</dt>
        <dd>{sample.projectLabel || sample.projectKey || "Chưa có"}</dd>
      </div>
      <div className={styles.ticketContextItem}>
        <dt>TicketType</dt>
        <dd>{sample.ticketTypeKey || "Chưa có"}</dd>
      </div>
      <div className={styles.ticketContextItem}>
        <dt>Severity</dt>
        <dd>{sample.severityCode || sample.severityLabel || "Chưa có"}</dd>
      </div>
      <div className={styles.ticketContextItem}>
        <dt>Status</dt>
        <dd>{sample.statusKey}</dd>
      </div>
    </dl>
  </section>
);

export default TicketSampleContext;
