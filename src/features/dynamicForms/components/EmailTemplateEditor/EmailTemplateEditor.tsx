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
  EMAIL_VARIABLE_WHITELIST,
  getEmailTemplateKey,
  type EmailTemplateType,
  type IEmailTemplate,
} from "../../models/emailTemplate";
import {
  hasBlockingFindings,
  type IFrmFinding,
} from "../../models/frmFinding";
import {
  FORM_SCOPE_TYPES,
  type IFormTemplateScope,
  type FormScopeType,
} from "../../models/formTemplate";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import { TemplatePreview } from "../TemplatePreview/TemplatePreview";
import styles from "./EmailTemplateEditor.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import {
  getEmailTemplateTypeLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import { EmailTemplateStartDraft } from "./EmailTemplateStartDraft";
import { EmailVariablePicker } from "./EmailVariablePicker";

const SCOPE_OPTIONS: IDropdownOption[] = FORM_SCOPE_TYPES.map((scope) => ({
  key: scope,
  text: getFormScopeLabel(scope),
  disabled: scope === "TicketType",
}));

const getStatusClassName = (status: IEmailTemplate["status"]): string => {
  switch (status) {
    case "Published":
      return `${styles.statusBadge} ${styles.statusPublished}`;
    case "Archived":
      return `${styles.statusBadge} ${styles.statusArchived}`;
    default:
      return `${styles.statusBadge} ${styles.statusDraft}`;
  }
};

export interface IEmailPreviewSampleOption {
  key: string;
  text: string;
}

export interface IEmailTemplateEditorProps {
  templates: readonly IEmailTemplate[];
  selected?: IEmailTemplate;
  preview?: IEmailTemplatePreview;
  findings?: readonly IFrmFinding[];
  focusPreviewFindings?: boolean;
  previewSamples: readonly IEmailPreviewSampleOption[];
  selectedPreviewSampleKey: string;
  isSaving?: boolean;
  canPublish?: boolean;
  canArchive?: boolean;
  onTemplates(): void;
  onSelect(template: IEmailTemplate): void;
  onStartDraft(
    templateType: EmailTemplateType,
    scope: IFormTemplateScope,
  ): void;
  onArchive(): void;
  onPreviewSampleChange(key: string): void;
  onChange(changes: Partial<IEmailTemplate>): void;
  onSave(): void;
  onPreview(): void;
  onPublish(): void;
}

export const EmailTemplateEditor: React.FC<IEmailTemplateEditorProps> = ({
  templates,
  selected,
  preview,
  findings = [],
  focusPreviewFindings,
  previewSamples,
  selectedPreviewSampleKey,
  isSaving,
  canPublish = true,
  canArchive = false,
  onTemplates,
  onSelect,
  onStartDraft,
  onArchive,
  onPreviewSampleChange,
  onChange,
  onSave,
  onPreview,
  onPublish,
}) => {
  const [isStartingDraft, setIsStartingDraft] = React.useState(false);
  const [isVariablesExpanded, setIsVariablesExpanded] = React.useState(false);

  const selectedIdentity = selected ? getEmailTemplateKey(selected) : undefined;
  const selectableTemplates = selected
    ? [
      selected,
      ...templates.filter((template) =>
        getEmailTemplateKey(template) !== selectedIdentity),
    ]
    : templates;

  const options: IDropdownOption[] = selectableTemplates.map((template) => ({
    key: getEmailTemplateKey(template),
    text: [
      getEmailTemplateTypeLabel(template.templateType),
      getFormScopeLabel(template.scope.type),
      template.scope.valueKey || "",
      getTemplateStatusLabel(template.status),
    ].filter(Boolean).join(" · "),
  }));

  const selectedKey = selected
    ? getEmailTemplateKey(selected)
    : undefined;
  const isDraft = selected?.status === "Draft";
  const hasBlockingValidation = hasBlockingFindings(findings);
  const scopeType = selected?.scope?.type || "Default";
  const errorFor = (fieldCode: string): string | undefined => findings
    .find((finding) => finding.fieldCode === fieldCode)?.message;

  return (
    <FrmManagementLayout
      activeArea="email"
      onTemplates={onTemplates}
      onEmailTemplates={() => undefined}
    >
      <section aria-labelledby="email-template-title" className={styles.container}>
        <div className={mainStyles.header}>
          <div>
            <h1 id="email-template-title">Mẫu email</h1>
            <p>Thiết lập nội dung thông báo email tự động khi xử lý yêu cầu hỗ trợ.</p>
          </div>
          <PrimaryButton
            text="Thêm mẫu email"
            iconProps={{ iconName: "Add" }}
            aria-expanded={isStartingDraft}
            aria-controls="frm-email-start-draft"
            onClick={() => setIsStartingDraft(true)}
            disabled={isSaving}
          />
        </div>

        {isStartingDraft && (
          <EmailTemplateStartDraft
            onStart={(templateType, scope) => {
              onStartDraft(templateType, scope);
              setIsStartingDraft(false);
            }}
            onCancel={() => setIsStartingDraft(false)}
          />
        )}

        <div className={styles.emailFullWidthLayout}>
          <div className={styles.metadataCard} aria-labelledby="email-template-metadata-title">
            <div className={styles.metadataCardHeader}>
              <div>
                <h2 id="email-template-metadata-title">Thông tin mẫu email</h2>
                <p>Chọn mẫu và xác định phạm vi áp dụng trước khi soạn nội dung.</p>
              </div>
            </div>
            <div className={styles.metadataRow}>
              <div className={styles.templateSelectField}>
                <Dropdown
                  label="Loại mẫu email"
                  options={options}
                  selectedKey={selectedKey}
                  onChange={(_event, option) => {
                    const next = selectableTemplates.find((template) =>
                      getEmailTemplateKey(template) === option?.key);
                    if (next) onSelect(next);
                  }}
                />
              </div>

              <div className={styles.scopeField}>
                <Dropdown
                  label="Phạm vi áp dụng"
                  required
                  options={SCOPE_OPTIONS}
                  selectedKey={scopeType}
                  disabled={!isDraft}
                  errorMessage={errorFor("ScopeType")}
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
              </div>

              {scopeType !== "Default" && (
                <div className={styles.valueKeyField}>
                  <TextField
                    label="Giá trị phạm vi"
                    required
                    value={selected?.scope?.valueKey || ""}
                    disabled={!isDraft}
                    errorMessage={errorFor("ScopeValueKey")}
                    onChange={(_event, value) => onChange({
                      scope: {
                        type: scopeType,
                        valueKey: value || "",
                      },
                    })}
                  />
                </div>
              )}

              <div className={styles.priorityField}>
                <TextField
                  label="Độ ưu tiên"
                  type="number"
                  required
                  value={Number.isNaN(selected?.priority)
                    ? ""
                    : String(selected?.priority ?? DEFAULT_EMAIL_TEMPLATE_PRIORITY)}
                  disabled={!isDraft}
                  errorMessage={errorFor("Priority")}
                  onChange={(_event, value) => onChange({
                    priority: value === "" ? Number.NaN : Number(value),
                  })}
                />
                <span className={styles.fieldHint}>Số nhỏ hơn được ưu tiên khi chọn mẫu phù hợp.</span>
              </div>

              <div className={styles.statusField}>
                <span className={styles.fieldLabel}>Trạng thái</span>
                {selected ? (
                  <span className={getStatusClassName(selected.status)}>
                    {getTemplateStatusLabel(selected.status)}
                  </span>
                ) : (
                  <span className={styles.statusEmpty}>Chưa chọn mẫu</span>
                )}
              </div>
            </div>

            <div className={styles.toggleVariablesBar}>
              <DefaultButton
                text={isVariablesExpanded
                  ? "Ẩn danh sách biến"
                  : `Hiện biến có thể chèn (${EMAIL_VARIABLE_WHITELIST.length})`}
                iconProps={{ iconName: isVariablesExpanded ? "ChevronUp" : "ChevronDown" }}
                onClick={() => setIsVariablesExpanded((current) => !current)}
              />
            </div>
          </div>

          {isVariablesExpanded && <EmailVariablePicker />}

          <div className={styles.contentEditorCard}>
            <div className={styles.contentEditorHeader}>
              <h2>Soạn nội dung</h2>
              <p>Chỉ dùng văn bản thường và các biến được phép.</p>
            </div>

            {!isDraft && selected && (
              <p className={styles.readOnlyNotice} role="status">
                Mẫu {getTemplateStatusLabel(selected.status).toLocaleLowerCase("vi")} chỉ dùng để xem trước và không thể chỉnh sửa.
              </p>
            )}

            <TextField
              label="Tiêu đề email"
              value={selected?.subject || ""}
              disabled={!isDraft}
              errorMessage={errorFor("Subject")}
              placeholder="Nhập tiêu đề email (ví dụ: Xác nhận tiếp nhận {{TicketNumber}})"
              onChange={(_event, value) => onChange({ subject: value || "" })}
            />

            <TextField
              label="Nội dung email"
              multiline
              rows={8}
              value={selected?.body || ""}
              disabled={!isDraft}
              errorMessage={errorFor("Body")}
              placeholder="Nhập nội dung mẫu email..."
              onChange={(_event, value) => onChange({ body: value || "" })}
            />

            <div className={styles.actionToolbar}>
              <div className={styles.previewControls} aria-label="Xem trước email">
                <Dropdown
                  label="Dữ liệu xem trước"
                  options={[...previewSamples]}
                  selectedKey={selectedPreviewSampleKey}
                  onChange={(_event, option) =>
                    option && onPreviewSampleChange(String(option.key))}
                />
                <DefaultButton text="Xem trước" onClick={onPreview} disabled={!selected} />
              </div>

              <div className={styles.primaryActionGroup} aria-label="Thao tác mẫu email">
                {isDraft && (
                  <DefaultButton
                    text="Lưu bản nháp"
                    onClick={onSave}
                    disabled={isSaving}
                  />
                )}
                {isDraft && canPublish && (
                  <PrimaryButton
                    text="Phát hành"
                    onClick={onPublish}
                    disabled={isSaving || hasBlockingValidation}
                  />
                )}
                {selected?.status === "Published" && canArchive && (
                  <DefaultButton
                    text="Lưu trữ"
                    onClick={onArchive}
                    disabled={isSaving}
                  />
                )}
              </div>
            </div>

            {isDraft && hasBlockingValidation && (
              <p className={styles.unsavedChangesNotice} role="status">
                Thay đổi chưa được lưu. Hãy sửa các trường được đánh dấu trước khi lưu bản nháp hoặc phát hành.
              </p>
            )}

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
