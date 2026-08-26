import * as React from "react";
import {
  Dropdown,
  Icon,
  type IDropdownOption,
  TextField,
} from "@fluentui/react";
import {
  DEFAULT_EMAIL_TEMPLATE_PRIORITY,
  EMAIL_TEMPLATE_TYPES,
  getEmailTemplateKey,
  type EmailTemplateType,
  type IEmailTemplate,
} from "../../models/emailTemplate";
import {
  FORM_SCOPE_TYPES,
  type FormScopeType,
} from "../../models/formTemplate";
import type { IFrmScopeCatalogPort } from "../../contracts/IFrmScopeCatalogPort";
import type { IFrmFinding } from "../../models/frmFinding";
import styles from "../../styles/EmailTemplateEditor.module.scss";
import {
  getEmailTemplateTypeLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import { useScopeCatalogOptions } from "../FormTemplateCatalog/useScopeCatalogOptions";

const scopeOptions: IDropdownOption[] = FORM_SCOPE_TYPES.map((scope) => ({
  key: scope,
  text: getFormScopeLabel(scope),
}));

const emailTypeOptions: IDropdownOption[] = EMAIL_TEMPLATE_TYPES.map((type) => ({
  key: type,
  text: getEmailTemplateTypeLabel(type),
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

const getScopeValueLabel = (scopeType: FormScopeType): string => {
  switch (scopeType) {
    case "Customer": return "Khách hàng";
    case "Project": return "Dự án";
    case "TicketType": return "Loại yêu cầu";
    case "Severity": return "Mức độ nghiêm trọng";
    case "Status": return "Trạng thái yêu cầu";
    default: return "Giá trị phạm vi";
  }
};

interface IReadOnlyValueProps {
  label: string;
  value: string;
  className?: string;
}

const ReadOnlyValue: React.FC<IReadOnlyValueProps> = ({ label, value, className }) => (
  <div className={`${styles.readOnlyValue} ${className || ""}`.trim()}>
    <span className={styles.fieldLabel}>{label}</span>
    <span className={styles.readOnlyValueText}>{value}</span>
  </div>
);

export interface IEmailTemplateMetadataCardProps {
  templates: readonly IEmailTemplate[];
  selected?: IEmailTemplate;
  findings: readonly IFrmFinding[];
  scopeCatalogPort?: IFrmScopeCatalogPort;
  isDraft: boolean;
  canEditIdentity: boolean;
  onSelect(template: IEmailTemplate): void;
  onChange(changes: Partial<IEmailTemplate>): void;
}

export const EmailTemplateMetadataCard: React.FC<IEmailTemplateMetadataCardProps> = ({
  templates,
  selected,
  findings,
  scopeCatalogPort,
  isDraft,
  canEditIdentity,
  onSelect,
  onChange,
}) => {
  const selectionKey = (template: IEmailTemplate): string => template.id
    ? `EMAIL-ID::${template.id}`
    : `EMAIL-LOCAL::${getEmailTemplateKey(template)}`;
  const selectedIdentity = selected ? selectionKey(selected) : undefined;
  const selectableTemplates = selected
    ? [selected, ...templates.filter((template) =>
      selectionKey(template) !== selectedIdentity)]
    : templates;
  const options: IDropdownOption[] = selectableTemplates.map((template) => ({
    key: selectionKey(template),
    text: [
      template.name,
      getEmailTemplateTypeLabel(template.templateType),
      getFormScopeLabel(template.scope.type),
      template.scope.valueKey || "",
      template.id ? getTemplateStatusLabel(template.status) : "",
    ].filter(Boolean).join(" · "),
  }));
  const scopeType = selected?.scope?.type || "Default";
  const scopeValueOptions = useScopeCatalogOptions(scopeType, scopeCatalogPort);
  const selectedScopeValue = selected?.scope?.valueKey;
  const displayScopeValueOptions = selectedScopeValue && !scopeValueOptions.some(
    (option) => String(option.key) === selectedScopeValue,
  )
    ? [{ key: selectedScopeValue, text: selectedScopeValue }, ...scopeValueOptions]
    : scopeValueOptions;
  const errorFor = (fieldCode: string): string | undefined => findings
    .find((finding) => finding.fieldCode === fieldCode)?.message;
  const isReadOnly = !!selected && !isDraft;

  return (
    <section className={styles.metadataCard} aria-labelledby="email-template-metadata-title">
      <div className={styles.metadataCardHeader}>
        <div>
          <h2 id="email-template-metadata-title" className={styles.sectionHeading}>
            <Icon iconName="Mail" />
            Mẫu email
          </h2>
          <p>Chọn mẫu cần làm việc, sau đó kiểm tra thông tin áp dụng.</p>
        </div>
      </div>

      <div className={styles.templateSelectField}>
        <Dropdown
          label="Tìm hoặc chọn mẫu email"
          placeholder={options.length ? "Chọn mẫu email" : "Chưa có mẫu email"}
          options={options}
          selectedKey={selectedIdentity}
          onChange={(_event, option) => {
            const next = selectableTemplates.find((template) =>
              selectionKey(template) === option?.key);
            if (next) onSelect(next);
          }}
        />
      </div>

      {!selected ? (
        <p className={styles.emptyGuidance} role="status">
          Chưa có mẫu được chọn. Hãy chọn một mẫu hoặc dùng “Thêm mẫu email” để bắt đầu.
        </p>
      ) : (
        <>
          <div
            className={styles.metadataRow}
            data-has-scope-value={scopeType !== "Default" ? "true" : "false"}
          >
            {isReadOnly ? (
              <>
                <ReadOnlyValue label="Tên mẫu email" value={selected.name} className={styles.nameField} />
                <ReadOnlyValue label="Loại mẫu email" value={getEmailTemplateTypeLabel(selected.templateType)} className={styles.typeField} />
                <ReadOnlyValue label="Phạm vi áp dụng" value={getFormScopeLabel(scopeType)} className={styles.scopeField} />
                {scopeType !== "Default" && (
                  <ReadOnlyValue label={getScopeValueLabel(scopeType)} value={selectedScopeValue || "—"} className={styles.valueKeyField} />
                )}
                <ReadOnlyValue label="Độ ưu tiên" value={String(selected.priority)} className={styles.priorityField} />
              </>
            ) : (
              <>
                <div className={styles.nameField}>
                  <TextField
                    label="Tên mẫu email"
                    required
                    value={selected.name}
                    maxLength={255}
                    errorMessage={errorFor("TemplateEmailName")}
                    onChange={(_event, value) => onChange({ name: value || "" })}
                  />
                </div>
                <div className={styles.typeField}>
                  {canEditIdentity ? (
                    <Dropdown
                      label="Loại mẫu email"
                      required
                      options={emailTypeOptions}
                      selectedKey={selected.templateType}
                      onChange={(_event, option) => option && onChange({
                        templateType: option.key as EmailTemplateType,
                      })}
                    />
                  ) : (
                    <ReadOnlyValue label="Loại mẫu email" value={getEmailTemplateTypeLabel(selected.templateType)} />
                  )}
                </div>
                <div className={styles.scopeField}>
                  {canEditIdentity ? (
                    <Dropdown
                      label="Phạm vi áp dụng"
                      options={scopeOptions}
                      selectedKey={scopeType}
                      errorMessage={errorFor("ScopeType")}
                      onChange={(_event, option) => {
                        if (!option) return;
                        onChange({ scope: { type: option.key as FormScopeType } });
                      }}
                    />
                  ) : (
                    <ReadOnlyValue label="Phạm vi áp dụng" value={getFormScopeLabel(scopeType)} />
                  )}
                </div>
                {scopeType !== "Default" && (
                  <div className={styles.valueKeyField}>
                    {canEditIdentity ? (
                      <Dropdown
                        label={getScopeValueLabel(scopeType)}
                        required
                        options={displayScopeValueOptions as IDropdownOption[]}
                        selectedKey={selectedScopeValue || undefined}
                        disabled={scopeValueOptions.length === 0}
                        errorMessage={errorFor("ScopeValueKey")}
                        onChange={(_event, option) => option && onChange({
                          scope: { type: scopeType, valueKey: String(option.key) },
                        })}
                      />
                    ) : (
                      <ReadOnlyValue label={getScopeValueLabel(scopeType)} value={selectedScopeValue || "—"} />
                    )}
                  </div>
                )}
                <div className={styles.priorityField}>
                  <TextField
                    label="Độ ưu tiên"
                    type="number"
                    required
                    value={Number.isNaN(selected.priority) ? "" : String(selected.priority ?? DEFAULT_EMAIL_TEMPLATE_PRIORITY)}
                    errorMessage={errorFor("Priority")}
                    onChange={(_event, value) => onChange({
                      priority: value === "" ? Number.NaN : Number(value),
                    })}
                  />
                  <span className={styles.fieldHint}>Số nhỏ hơn được ưu tiên khi chọn mẫu phù hợp.</span>
                </div>
              </>
            )}
            <div className={styles.statusField}>
              <span className={styles.fieldLabel}>Trạng thái</span>
              {selected.id && (
                <span className={getStatusClassName(selected.status)}>
                  {getTemplateStatusLabel(selected.status)}
                </span>
              )}
            </div>
          </div>

          <details className={styles.technicalDetails}>
            <summary>Thông tin kỹ thuật</summary>
            <ReadOnlyValue
              label="ID SharePoint"
              value={selected.id ? `#${selected.id}` : "Chưa lưu"}
            />
          </details>
        </>
      )}
    </section>
  );
};
