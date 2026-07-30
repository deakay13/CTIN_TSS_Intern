import * as React from "react";
import { MessageBar, MessageBarType, PrimaryButton, Spinner } from "@fluentui/react";
import type { FormAnswerValue, FormAnswers } from "../../models/formResponse";
import type { IResolvedRuntimeForm } from "../../models/runtimeForm";
import { DynamicFieldRenderer } from "./DynamicFieldRenderer";
import styles from "../DynamicForms.module.scss";

export interface IRuntimeFormProps {
  form?: IResolvedRuntimeForm;
  answers: FormAnswers;
  findings?: readonly string[];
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
  if (isLoading) return <Spinner label="Đang tải biểu mẫu động..." />;
  if (!form) return <MessageBar messageBarType={MessageBarType.warning}>Không có biểu mẫu động phù hợp.</MessageBar>;

  return (
    <section className={styles.runtimeForm} aria-label={`${form.template.action} biểu mẫu động`}>
      <h3>{form.template.name}</h3>
      {findings.length > 0 && (
        <MessageBar messageBarType={MessageBarType.error}>
          <ul className={styles.findings}>
            {findings.map((finding, index) => <li key={`${finding}-${index}`}>{finding}</li>)}
          </ul>
        </MessageBar>
      )}
      {form.fields.map((field) => (
        <DynamicFieldRenderer
          key={field.fieldCode}
          field={field}
          value={answers[field.fieldCode]}
          disabled={isSubmitting}
          onChange={(value) => onChange(field.fieldCode, value)}
        />
      ))}
      <PrimaryButton text="Gửi biểu mẫu" onClick={onSubmit} disabled={isSubmitting} />
    </section>
  );
};
