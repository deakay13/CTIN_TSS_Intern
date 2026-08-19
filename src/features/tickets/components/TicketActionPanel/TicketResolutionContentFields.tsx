import * as React from "react";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketActionPanel.module.scss";

export type TicketResolutionContentMode = "process" | "resolve" | "close" | "readonly";

export interface ITicketResolutionContentFieldsProps {
  value: ITicketResolutionContent;
  mode: TicketResolutionContentMode;
  disabled?: boolean;
  onChange?(value: ITicketResolutionContent): void;
}

export const TicketResolutionContentFields: React.FC<ITicketResolutionContentFieldsProps> = ({
  value,
  mode,
  disabled = false,
  onChange,
}) => {
  const readOnly = mode === "readonly";
  const update = (field: keyof ITicketResolutionContent, next: string): void => {
    if (onChange) onChange({ ...value, [field]: next });
  };
  const required = (field: keyof ITicketResolutionContent): boolean =>
    mode === "close" || (mode === "resolve" && field === "resolution");

  return (
    <fieldset className={styles.resolutionFields} disabled={disabled}>
      <legend>Nội dung xử lý</legend>
      <label className={styles.fieldLabel} htmlFor="ticket-root-cause">
        Nguyên nhân gốc{required("rootCause") && <b aria-hidden="true"> *</b>}
      </label>
      <textarea id="ticket-root-cause" className={styles.textArea} readOnly={readOnly} value={value.rootCause || ""} onChange={(event) => update("rootCause", event.target.value)} />
      <label className={styles.fieldLabel} htmlFor="ticket-workaround">
        Giải pháp tạm thời{required("workaround") && <b aria-hidden="true"> *</b>}
      </label>
      <textarea id="ticket-workaround" className={styles.textArea} readOnly={readOnly} value={value.workaround || ""} onChange={(event) => update("workaround", event.target.value)} />
      <label className={styles.fieldLabel} htmlFor="ticket-resolution">
        Giải pháp cuối cùng{required("resolution") && <b aria-hidden="true"> *</b>}
      </label>
      <textarea id="ticket-resolution" className={styles.textArea} readOnly={readOnly} value={value.resolution || ""} onChange={(event) => update("resolution", event.target.value)} />
    </fieldset>
  );
};
