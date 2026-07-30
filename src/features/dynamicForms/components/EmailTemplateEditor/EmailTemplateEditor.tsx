import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
  TextField,
} from "@fluentui/react";
import {
  DEFAULT_EMAIL_TEMPLATE_PRIORITY,
  EMAIL_TEMPLATE_TYPES,
  EMAIL_VARIABLE_WHITELIST,
  type EmailTemplateType,
  type IEmailTemplateVersion,
} from "../../models/emailTemplate";
import {
  FORM_SCOPE_TYPES,
  type FormScopeType,
} from "../../models/formTemplate";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import { TemplatePreview } from "../TemplatePreview/TemplatePreview";
import styles from "../DynamicForms.module.scss";
import {
  getEmailTemplateTypeLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";

const SCOPE_OPTIONS: IDropdownOption[] = FORM_SCOPE_TYPES.map((scope) => ({
  key: scope,
  text: getFormScopeLabel(scope),
}));

const EMAIL_TYPE_OPTIONS: IDropdownOption[] = EMAIL_TEMPLATE_TYPES.map((type) => ({
  key: type,
  text: getEmailTemplateTypeLabel(type),
}));

export interface IEmailPreviewSampleOption {
  key: string;
  text: string;
}

export interface IEmailTemplateEditorProps {
  templates: readonly IEmailTemplateVersion[];
  selected?: IEmailTemplateVersion;
  preview?: IEmailTemplatePreview;
  focusPreviewFindings?: boolean;
  previewSamples: readonly IEmailPreviewSampleOption[];
  selectedPreviewSampleKey: string;
  isSaving?: boolean;
  onTemplates(): void;
  onSelect(template: IEmailTemplateVersion): void;
  onStartDraft(templateType: EmailTemplateType): void;
  onCreateNextDraft(): void;
  onPreviewSampleChange(key: string): void;
  onChange(changes: Partial<IEmailTemplateVersion>): void;
  onSave(): void;
  onPreview(): void;
  onPublish(): void;
}

export const EmailTemplateEditor: React.FC<IEmailTemplateEditorProps> = ({
  templates,
  selected,
  preview,
  focusPreviewFindings,
  previewSamples,
  selectedPreviewSampleKey,
  isSaving,
  onTemplates,
  onSelect,
  onStartDraft,
  onCreateNextDraft,
  onPreviewSampleChange,
  onChange,
  onSave,
  onPreview,
  onPublish,
}) => {
  const [isStartingDraft, setIsStartingDraft] = React.useState(false);
  const [newTemplateType, setNewTemplateType] =
    React.useState<EmailTemplateType>("Acknowledgement");
  const selectableTemplates = selected && !templates.some((template) =>
    template.templateType === selected.templateType &&
    template.version === selected.version)
    ? [selected, ...templates]
    : templates;
  const options: IDropdownOption[] = selectableTemplates.map((template) => ({
    key: `${template.templateType}::${template.version}`,
    text: `${getEmailTemplateTypeLabel(template.templateType)} · v${template.version} · ${getTemplateStatusLabel(template.status)}`,
  }));
  const selectedKey = selected
    ? `${selected.templateType}::${selected.version}`
    : undefined;
  const isDraft = selected?.status === "Draft";
  const scopeType = selected?.scope?.type || "Default";

  return (
    <FrmManagementLayout
      activeArea="email"
      onTemplates={onTemplates}
      onEmailTemplates={() => undefined}
    >
      <section aria-labelledby="email-template-title">
        <div className={styles.header}>
          <h1 id="email-template-title">Mẫu email</h1>
          <PrimaryButton
            text="Thêm mẫu email"
            onClick={() => setIsStartingDraft(true)}
            disabled={isSaving}
          />
        </div>
        {isStartingDraft && (
          <div className={`${styles.card} ${styles.emailStartDraft}`}>
            <Dropdown
              label="Loại mẫu email"
              required
              options={EMAIL_TYPE_OPTIONS}
              selectedKey={newTemplateType}
              onChange={(_event, option) =>
                option && setNewTemplateType(option.key as EmailTemplateType)}
            />
            <div className={styles.actions}>
              <PrimaryButton
                text="Tiếp tục"
                onClick={() => {
                  onStartDraft(newTemplateType);
                  setIsStartingDraft(false);
                }}
              />
              <DefaultButton
                text="Hủy"
                onClick={() => setIsStartingDraft(false)}
              />
            </div>
          </div>
        )}
        <div className={styles.emailGrid}>
          <div className={styles.card}>
            <Dropdown
              label="Loại mẫu email"
              options={options}
              selectedKey={selectedKey}
              onChange={(_event, option) => {
                const next = selectableTemplates.find((template) =>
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
            <div className={styles.fieldConfiguration}>
              <Dropdown
                label="Phạm vi áp dụng"
                required
                options={SCOPE_OPTIONS}
                selectedKey={scopeType}
                disabled={!isDraft}
                onChange={(_event, option) => {
                  if (!option) return;
                  const nextScope = option.key as FormScopeType;
                  onChange({
                    scope: {
                      type: nextScope,
                      valueKey: nextScope === "Default"
                        ? undefined
                        : selected?.scope?.valueKey,
                    },
                  });
                }}
              />
              {scopeType !== "Default" && (
                <TextField
                  label="Giá trị phạm vi"
                  required
                  value={selected?.scope?.valueKey || ""}
                  disabled={!isDraft}
                  onChange={(_event, value) => onChange({
                    scope: {
                      type: scopeType,
                      valueKey: value || "",
                    },
                  })}
                />
              )}
              <TextField
                label="Độ ưu tiên"
                type="number"
                required
                value={String(
                  selected?.priority ?? DEFAULT_EMAIL_TEMPLATE_PRIORITY,
                )}
                disabled={!isDraft}
                onChange={(_event, value) => onChange({
                  priority: Number(value || 0),
                })}
              />
              <TextField
                label="Trạng thái"
                value={selected
                  ? getTemplateStatusLabel(selected.status)
                  : ""}
                readOnly
              />
            </div>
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
            <div className={styles.previewControls}>
              <Dropdown
                label="Dữ liệu xem trước"
                options={[...previewSamples]}
                selectedKey={selectedPreviewSampleKey}
                onChange={(_event, option) =>
                  option && onPreviewSampleChange(String(option.key))}
              />
              <DefaultButton text="Xem trước" onClick={onPreview} disabled={!selected} />
            </div>
            <div className={styles.actions}>
              {isDraft && (
                <>
                  <DefaultButton
                    text="Lưu bản nháp"
                    onClick={onSave}
                    disabled={isSaving}
                  />
                  <PrimaryButton
                    text="Phát hành"
                    onClick={onPublish}
                    disabled={isSaving}
                  />
                </>
              )}
              {selected?.status === "Published" && (
                <PrimaryButton
                  text="Tạo bản nháp phiên bản mới"
                  onClick={onCreateNextDraft}
                  disabled={isSaving}
                />
              )}
            </div>
            <TemplatePreview
              title="Xem trước email"
              preview={preview}
              focusOnBlockingFindings={focusPreviewFindings}
            />
          </div>
        </div>
      </section>
    </FrmManagementLayout>
  );
};
