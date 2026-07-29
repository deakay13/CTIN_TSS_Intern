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
    text: `${template.templateType} v${template.version} · ${template.status}`,
  }));
  const selectedKey = selected
    ? `${selected.templateType}::${selected.version}`
    : undefined;
  const isDraft = selected?.status === "Draft";

  return (
    <section className={styles.shell} aria-labelledby="email-template-title">
      <h1 id="email-template-title">Email Templates</h1>
      <div className={styles.emailGrid}>
        <div className={styles.card}>
          <Dropdown
            label="Template"
            options={options}
            selectedKey={selectedKey}
            onChange={(_event, option) => {
              const next = templates.find((template) =>
                `${template.templateType}::${template.version}` === option?.key);
              if (next) onSelect(next);
            }}
          />
          <p>Allowed variables are validated before publish.</p>
          <DefaultButton
            text="Create next Draft"
            onClick={onCreateNextVersion}
            disabled={!selected || isDraft || isSaving}
          />
        </div>
        <div className={styles.shell}>
          <TextField
            label="Subject"
            value={selected?.subject || ""}
            disabled={!isDraft}
            onChange={(_event, value) => onChange({ subject: value || "" })}
          />
          <TextField
            label="Body"
            multiline
            rows={8}
            value={selected?.body || ""}
            disabled={!isDraft}
            onChange={(_event, value) => onChange({ body: value || "" })}
          />
          <div className={styles.actions}>
            <DefaultButton
              text="Preview"
              onClick={onPreview}
              disabled={!selected}
            />
            <DefaultButton
              text="Save Draft"
              onClick={onSave}
              disabled={!isDraft || isSaving}
            />
            <PrimaryButton
              text="Publish"
              onClick={onPublish}
              disabled={!isDraft || isSaving}
            />
          </div>
          <TemplatePreview title="Email Preview" preview={preview} />
        </div>
      </div>
    </section>
  );
};
