import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
  TextField,
} from "@fluentui/react";
import {
  EMAIL_VARIABLE_WHITELIST,
  type IEmailTemplateVersion,
} from "../../models/emailTemplate";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import { TemplatePreview } from "../TemplatePreview/TemplatePreview";
import styles from "../DynamicForms.module.scss";
import {
  getEmailTemplateTypeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";

export interface IEmailTemplateEditorProps {
  templates: readonly IEmailTemplateVersion[];
  selected?: IEmailTemplateVersion;
  preview?: IEmailTemplatePreview;
  isSaving?: boolean;
  onTemplates(): void;
  onSelect(template: IEmailTemplateVersion): void;
  onChange(changes: Partial<IEmailTemplateVersion>): void;
  onSave(): void;
  onPreview(): void;
  onPublish(): void;
}

export const EmailTemplateEditor: React.FC<IEmailTemplateEditorProps> = ({
  templates,
  selected,
  preview,
  isSaving,
  onTemplates,
  onSelect,
  onChange,
  onSave,
  onPreview,
  onPublish,
}) => {
  const options: IDropdownOption[] = templates.map((template) => ({
    key: `${template.templateType}::${template.version}`,
    text: `${getEmailTemplateTypeLabel(template.templateType)} · ${getTemplateStatusLabel(template.status)}`,
  }));
  const selectedKey = selected
    ? `${selected.templateType}::${selected.version}`
    : undefined;
  const isDraft = selected?.status === "Draft";

  return (
    <FrmManagementLayout
      activeArea="email"
      onTemplates={onTemplates}
      onEmailTemplates={() => undefined}
    >
      <section aria-labelledby="email-template-title">
        <h1 id="email-template-title">Mẫu email</h1>
        <div className={styles.emailGrid}>
          <div className={styles.card}>
            <Dropdown
              label="Loại mẫu email"
              options={options}
              selectedKey={selectedKey}
              onChange={(_event, option) => {
                const next = templates.find((template) =>
                  `${template.templateType}::${template.version}` === option?.key);
                if (next) onSelect(next);
              }}
            />
            <h2 className={styles.sectionHeading}>Biến được phép</h2>
            <ul className={styles.variableList}>
              {EMAIL_VARIABLE_WHITELIST.map((variable) => (
                <li key={variable}>{`{{${variable}}}`}</li>
              ))}
            </ul>
          </div>
          <div className={styles.shell}>
            <TextField
              label="Tiêu đề email"
              value={selected?.subject || ""}
              disabled={!isDraft}
              onChange={(_event, value) => onChange({ subject: value || "" })}
            />
            <TextField
              label="Nội dung email"
              multiline
              rows={8}
              value={selected?.body || ""}
              disabled={!isDraft}
              onChange={(_event, value) => onChange({ body: value || "" })}
            />
            <div className={styles.actions}>
              <DefaultButton text="Xem trước" onClick={onPreview} disabled={!selected} />
              <DefaultButton
                text="Lưu bản nháp"
                onClick={onSave}
                disabled={!isDraft || isSaving}
              />
              <PrimaryButton
                text="Phát hành"
                onClick={onPublish}
                disabled={!isDraft || isSaving}
              />
            </div>
            <TemplatePreview title="Xem trước email" preview={preview} />
          </div>
        </div>
      </section>
    </FrmManagementLayout>
  );
};
