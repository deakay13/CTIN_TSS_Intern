import * as React from "react";

import { TICKET_SEVERITIES, TICKET_SOURCES, type TicketSeverity, type TicketSource } from "@features/supportCore";
import styles from "./TicketForm.module.scss";

export interface ITicketFormValues {
  summary: string;
  requesterEmail: string;
  source: TicketSource;
  severity: TicketSeverity;
}

export interface ITicketFormProps {
  initialValues: ITicketFormValues;
  isSubmitting?: boolean;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
}

export const TicketForm: React.FC<ITicketFormProps> = ({ initialValues, isSubmitting, onSubmit }) => {
  const [values, setValues] = React.useState<ITicketFormValues>(initialValues);

  const update = <TKey extends keyof ITicketFormValues>(key: TKey, value: ITicketFormValues[TKey]): void => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(values);
      }}
    >
      <label>
        Tóm tắt
        <input value={values.summary} onChange={(event) => update("summary", event.target.value)} required />
      </label>
      <label>
        Email người yêu cầu
        <input value={values.requesterEmail} onChange={(event) => update("requesterEmail", event.target.value)} required type="email" />
      </label>
      <label>
        Kênh tiếp nhận
        <select value={values.source} onChange={(event) => update("source", event.target.value as TicketSource)}>
          {TICKET_SOURCES.map((source) => <option key={source} value={source}>{source}</option>)}
        </select>
      </label>
      <label>
        Mức độ ảnh hưởng
        <select value={values.severity} onChange={(event) => update("severity", event.target.value as TicketSeverity)}>
          {TICKET_SEVERITIES.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
        </select>
      </label>
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Đang lưu..." : "Lưu yêu cầu"}</button>
    </form>
  );
};
