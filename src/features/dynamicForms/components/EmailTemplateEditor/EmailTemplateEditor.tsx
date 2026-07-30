import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
  TextField,
} from "@fluentui/react";
import type { IEmailTemplateVersion } from "../../models/emailTemplate";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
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
  onSelect(template: IEmailTemplateVersion): void;
  onChange(changes: Partial<IEmailTemplateVersion>): void;
  onCreateNextVersion(): void;
  onSave(): void;
  onPreview(): void;
  onPublish(): void;
}

export const EmailTemplateEditor: React.FC<IEmailTemplateEditorProps> = ({
  templates,
  selected,
  preview,
  isSaving,
  onSelect,
  onChange,
  onCreateNextVersion,
  onSave,
  onPreview,
  onPublish,
}) => {
  const options: IDropdownOption[] = templates.map((template) => ({
    key: `${template.templateType}::${template.version}`,
    text: `${getEmailTemplateTypeLabel(template.templateType)} v${template.version} · ${getTemplateStatusLabel(template.status)}`,
  }));
  const selectedKey = selected
    ? `${selected.templateType}::${selected.version}`
    : undefined;
  const isDraft = selected?.status === "Draft";

  return (
    <section className={styles.shell} aria-labelledby="email-template-title">
      <h1 id="email-template-title">Mẫu email</h1>
      <div className={styles.emailGrid}>
        <div className={styles.card}>
          <Dropdown
            label="Mẫu email"
            options={options}
            selectedKey={selectedKey}
            onChange={(_event, option) => {
              const next = templates.find((template) =>
                `${template.templateType}::${template.version}` === option?.key);
              if (next) onSelect(next);
            }}
          />
          <p>Các biến cho phép sẽ được kiểm tra trước khi phát hành.</p>
          <DefaultButton
            text="Tạo bản nháp phiên bản mới"
            onClick={onCreateNextVersion}
            disabled={!selected || isDraft || isSaving}
          />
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
            <DefaultButton
              text="Xem trước"
              onClick={onPreview}
              disabled={!selected}
            />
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
  );
};
