import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";
import { EMAIL_VARIABLE_WHITELIST } from "../../models/emailTemplate";
import styles from "./EmailVariablePicker.module.scss";

export const EmailVariablePicker: React.FC = () => {
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);

  const handleCopy = (variable: string): void => {
    const token = `{{${variable}}}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(token).catch(() => undefined);
    }
    setCopiedToken(variable);
    setTimeout(() => {
      setCopiedToken((current) => (current === variable ? null : current));
    }, 2000);
  };

  return (
    <div className={styles.variablePickerCard}>
      <div className={styles.variablePickerHeader}>
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Icon iconName="Code" style={{ color: "#0078d4" }} />
            Biến có thể chèn
          </h2>
          <p>Sao chép biến và dán vào tiêu đề hoặc nội dung email.</p>
        </div>
        <span aria-live="polite" className={styles.copyFeedback}>
          {copiedToken ? `Đã sao chép {{${copiedToken}}}` : ""}
        </span>
      </div>
      <ul className={styles.chipList}>
        {EMAIL_VARIABLE_WHITELIST.map((variable) => (
          <li key={variable} className={styles.chipItem}>
            <code className={styles.chipToken}>{`{{${variable}}}`}</code>
            <IconButton
              iconProps={{ iconName: "Copy" }}
              title={`Sao chép {{${variable}}}`}
              ariaLabel={`Sao chép biến {{${variable}}}`}
              className={styles.chipCopyButton}
              onClick={() => handleCopy(variable)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
};
