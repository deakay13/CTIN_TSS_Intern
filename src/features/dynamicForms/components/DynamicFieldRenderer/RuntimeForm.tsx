import * as React from "react";
import { MessageBar, MessageBarType, PrimaryButton, Spinner } from "@fluentui/react";
import type { FormAnswerValue, FormAnswers } from "../../models/formResponse";
import type {
  IFormValidationFinding,
  IResolvedRuntimeForm,
} from "../../models/runtimeForm";
import { DynamicFieldRenderer } from "./DynamicFieldRenderer";
import styles from "../../styles/DynamicForms.module.scss";

export interface IRuntimeFormProps {
  form?: IResolvedRuntimeForm;
  answers: FormAnswers;
  findings?: readonly IFormValidationFinding[];
  isLoading?: boolean;
  isSubmitting?: boolean;
  onChange(fieldCode: string, value: FormAnswerValue): void;
  onSubmit(): void;
}

export const RuntimeForm: React.FC<IRuntimeFormProps> = ({
  form,
  answers,
  findings = [],
  isLoading,
  isSubmitting,
  onChange,
  onSubmit,
}) => {
  if (isLoading) return <Spinner label="Đang tải biểu mẫu ..." />;
  if (!form) return <MessageBar messageBarType={MessageBarType.warning}>Không có biểu mẫu động phù hợp.</MessageBar>;

  return (
    <form
      className={styles.runtimeForm}
      aria-labelledby="frm-runtime-form-title"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <h3 id="frm-runtime-form-title">{form.template.name}</h3>
      {findings.length > 0 && (
        <MessageBar
          messageBarType={MessageBarType.error}
          role="alert"
        >
          <ul className={styles.findings}>
            {findings.map((finding, index) => (
              <li key={`${finding.code}-${finding.fieldCode || "form"}-${index}`}>
                {finding.message}
              </li>
            ))}
          </ul>
        </MessageBar>
      )}
      {form.fields.map((field) => (
        <DynamicFieldRenderer
          key={field.fieldCode}
          field={field}
          value={answers[field.fieldCode]}
          errorMessage={findings.find(
            (finding) => finding.fieldCode === field.fieldCode,
          )?.message}
          disabled={isSubmitting}
          onChange={(value) => onChange(field.fieldCode, value)}
        />
      ))}
      <PrimaryButton
        type="submit"
        text={isSubmitting ? "Đang gửi..." : "Gửi biểu mẫu"}
        disabled={isSubmitting}
      />
    </form>
  );
};
