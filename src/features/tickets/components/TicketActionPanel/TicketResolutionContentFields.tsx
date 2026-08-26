import * as React from "react";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketActionPanel.module.scss";
import type {
  TicketResolutionContentErrors,
  TicketResolutionContentRequirements,
} from "./ticketResolutionFormSync";

export type TicketResolutionContentMode = "process" | "resolve" | "close" | "readonly";

export interface ITicketResolutionContentFieldsProps {
  value: ITicketResolutionContent;
  mode: TicketResolutionContentMode;
  disabled?: boolean;
  requiredFields?: TicketResolutionContentRequirements;
  errors?: TicketResolutionContentErrors;
  onChange?(value: ITicketResolutionContent): void;
}

const ERROR_IDS: Record<keyof ITicketResolutionContent, string> = {
  rootCause: "ticket-root-cause-error",
  workaround: "ticket-workaround-error",
  resolution: "ticket-resolution-error",
};

export const TicketResolutionContentFields: React.FC<ITicketResolutionContentFieldsProps> = ({
  value,
  mode,
  disabled = false,
  requiredFields,
  errors,
  onChange,
}) => {
  const readOnly = mode === "readonly";
  const update = (field: keyof ITicketResolutionContent, next: string): void => {
    if (onChange) onChange({ ...value, [field]: next });
  };
  const required = (field: keyof ITicketResolutionContent): boolean =>
    requiredFields && Object.prototype.hasOwnProperty.call(requiredFields, field)
      ? Boolean(requiredFields[field])
      : mode === "close" || (mode === "resolve" && field === "resolution");
  const errorMessage = (field: keyof ITicketResolutionContent): string | undefined => errors?.[field];

  return (
    <fieldset className={styles.resolutionFields} disabled={disabled}>
      <legend>Nội dung xử lý</legend>
      <label className={styles.fieldLabel} htmlFor="ticket-root-cause">
        Nguyên nhân gốc{required("rootCause") && <b aria-hidden="true"> *</b>}
      </label>
      <textarea
        id="ticket-root-cause"
        aria-describedby={errorMessage("rootCause") ? ERROR_IDS.rootCause : undefined}
        aria-invalid={Boolean(errorMessage("rootCause"))}
        aria-required={required("rootCause")}
        className={`${styles.textArea} ${errorMessage("rootCause") ? styles.hasError : ""}`}
        readOnly={readOnly}
        required={required("rootCause")}
        value={value.rootCause || ""}
        onChange={(event) => update("rootCause", event.target.value)}
      />
      {errorMessage("rootCause") && <span id={ERROR_IDS.rootCause} className={styles.validationError} role="alert">{errorMessage("rootCause")}</span>}
      <label className={styles.fieldLabel} htmlFor="ticket-workaround">
        Giải pháp tạm thời{required("workaround") && <b aria-hidden="true"> *</b>}
      </label>
      <textarea
        id="ticket-workaround"
        aria-describedby={errorMessage("workaround") ? ERROR_IDS.workaround : undefined}
        aria-invalid={Boolean(errorMessage("workaround"))}
        aria-required={required("workaround")}
        className={`${styles.textArea} ${errorMessage("workaround") ? styles.hasError : ""}`}
        readOnly={readOnly}
        required={required("workaround")}
        value={value.workaround || ""}
        onChange={(event) => update("workaround", event.target.value)}
      />
      {errorMessage("workaround") && <span id={ERROR_IDS.workaround} className={styles.validationError} role="alert">{errorMessage("workaround")}</span>}
      <label className={styles.fieldLabel} htmlFor="ticket-resolution">
        Giải pháp cuối cùng{required("resolution") && <b aria-hidden="true"> *</b>}
      </label>
      <textarea
        id="ticket-resolution"
        aria-describedby={errorMessage("resolution") ? ERROR_IDS.resolution : undefined}
        aria-invalid={Boolean(errorMessage("resolution"))}
        aria-required={required("resolution")}
        className={`${styles.textArea} ${errorMessage("resolution") ? styles.hasError : ""}`}
        readOnly={readOnly}
        required={required("resolution")}
        value={value.resolution || ""}
        onChange={(event) => update("resolution", event.target.value)}
      />
      {errorMessage("resolution") && <span id={ERROR_IDS.resolution} className={styles.validationError} role="alert">{errorMessage("resolution")}</span>}
    </fieldset>
  );
};
