import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";
import { EMAIL_VARIABLE_WHITELIST } from "../../models/emailTemplate";
import styles from "../../styles/EmailVariablePicker.module.scss";

interface IEmailVariableGroup {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly variables: readonly string[];
}

const VARIABLE_GROUPS: readonly IEmailVariableGroup[] = [
  {
    key: "ticket",
    label: "Thông tin phiếu yêu cầu",
    description: "Các trường định danh và trạng thái hiện tại của yêu cầu.",
    variables: ["TicketNumber", "Summary", "Status", "SeverityCode"],
  },
  {
    key: "people",
    label: "Người liên quan",
    description: "Địa chỉ email lấy từ người yêu cầu và nhân sự được giao xử lý thực tế.",
    variables: ["RequesterName", "RequesterEmail", "AssigneeName", "AssigneeEmail", "AssigneePhone"],
  },
  {
    key: "outcome",
    label: "Kết quả xử lý",
    description: "Thông tin được ghi nhận trong quá trình xử lý, đóng hoặc chuyển cấp.",
    variables: ["IssueDescription", "RootCause", "Workaround", "Resolution", "EscalationLevel", "EscalationReason"],
  },
];

const VARIABLE_HINTS: Readonly<Record<string, string>> = {
  TicketNumber: "Mã phiếu yêu cầu hiển thị cho người dùng",
  Summary: "Tiêu đề hoặc nội dung tóm tắt yêu cầu",
  Status: "Trạng thái hiện tại của phiếu yêu cầu",
  SeverityCode: "Mã mức độ nghiêm trọng",
  RequesterName: "Họ tên người yêu cầu",
  RequesterEmail: "Email người yêu cầu",
  AssigneeName: "Họ tên kỹ sư hoặc nhân sự xử lý",
  AssigneeEmail: "Email nhân sự được giao xử lý",
  AssigneePhone: "Số điện thoại liên hệ của kỹ sư xử lý",
  IssueDescription: "Mô tả chi tiết lỗi hoặc sự cố",
  RootCause: "Nguyên nhân gốc của sự cố",
  Workaround: "Giải pháp tạm thời đã áp dụng",
  Resolution: "Giải pháp cuối cùng",
  EscalationLevel: "Cấp độ chuyển cấp",
  EscalationReason: "Lý do chuyển cấp",
};

export const QUICK_EMAIL_VARIABLES: readonly string[] = [
  "TicketNumber",
  "Summary",
  "Status",
  "RequesterName",
  "AssigneeName",
  "Resolution",
];

export type EmailVariableInsertionTarget = "subject" | "body";

export interface IEmailVariablePickerProps {
  readonly disabled?: boolean;
  readonly insertionTarget: EmailVariableInsertionTarget;
  onInsert(variable: string): void;
}

export const EmailVariablePicker: React.FC<IEmailVariablePickerProps> = ({
  disabled = false,
  insertionTarget,
  onInsert,
}) => {
  const [insertedToken, setInsertedToken] = React.useState<string | null>(null);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleInsert = (variable: string): void => {
    if (disabled) return;
    onInsert(variable);
    setInsertedToken(variable);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setInsertedToken((current) => (current === variable ? null : current));
    }, 2000);
  };

  const targetLabel = insertionTarget === "subject"
    ? "Tiêu đề email"
    : "Nội dung email";

  return (
    <div className={styles.variablePickerCard}>
      <div className={styles.variablePickerHeader}>
        <div>
          <h2>
            <Icon iconName="Code" />
            Biến có thể chèn
          </h2>
          <p>Chọn ô tiêu đề hoặc nội dung, sau đó chèn biến tại vị trí con trỏ.</p>
        </div>
        <span aria-live="polite" className={styles.copyFeedback}>
          {insertedToken
            ? `Đã chèn {{${insertedToken}}} vào ${targetLabel}`
            : `Đang chèn vào: ${targetLabel}`}
        </span>
      </div>

      {/* Quick Chips Row */}
      <div className={styles.quickChipsBar} role="toolbar" aria-label="Biến thông dụng chèn nhanh">
        <span className={styles.quickChipsLabel}>Biến thường dùng:</span>
        <div className={styles.quickChipsList}>
          {QUICK_EMAIL_VARIABLES.map((variable) => (
            <button
              key={variable}
              type="button"
              className={styles.quickChipButton}
              disabled={disabled}
              title={`Chèn biến {{${variable}}} vào ${targetLabel}`}
              aria-label={`Chèn biến {{${variable}}} vào ${targetLabel}`}
              onClick={() => handleInsert(variable)}
            >
              <span>{`+ {{${variable}}}`}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.variableGroups}>
        {VARIABLE_GROUPS.map((group) => (
          <section key={group.key} className={styles.variableGroup} aria-labelledby={`email-variable-group-${group.key}`}>
            <div>
              <h3 id={`email-variable-group-${group.key}`} className={styles.groupTitle}>{group.label}</h3>
              <p className={styles.groupHint}>{group.description}</p>
            </div>
            <ul className={styles.chipList}>
              {group.variables.filter((variable) => EMAIL_VARIABLE_WHITELIST.includes(variable as typeof EMAIL_VARIABLE_WHITELIST[number])).map((variable) => (
                <li key={variable} className={styles.chipItem}>
                  <div className={styles.chipItemBody}>
                    <code className={styles.chipToken}>{`{{${variable}}}`}</code>
                    <span className={styles.variableDescription}>{VARIABLE_HINTS[variable]}</span>
                  </div>
                  <IconButton
                    iconProps={{ iconName: "InsertTextBox" }}
                    title={`Chèn {{${variable}}} vào ${targetLabel}`}
                    ariaLabel={`Chèn biến {{${variable}}} vào ${targetLabel}`}
                    className={styles.chipCopyButton}
                    disabled={disabled}
                    onClick={() => handleInsert(variable)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};
