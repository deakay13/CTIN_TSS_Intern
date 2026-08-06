import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  Icon,
  type IDropdownOption,
  TextField,
} from "@fluentui/react";
import {
  DEFAULT_EMAIL_TEMPLATE_PRIORITY,
  EMAIL_VARIABLE_WHITELIST,
  getEmailTemplateKey,
  type IEmailTemplate,
} from "../../models/emailTemplate";
import {
  FORM_SCOPE_TYPES,
  type FormScopeType,
} from "../../models/formTemplate";
import type { IFrmFinding } from "../../models/frmFinding";
import styles from "./EmailTemplateEditor.module.scss";
import {
  getEmailTemplateTypeLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";

const scopeOptions: IDropdownOption[] = FORM_SCOPE_TYPES.map((scope) => ({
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

export interface IEmailTemplateMetadataCardProps {
  templates: readonly IEmailTemplate[];
  selected?: IEmailTemplate;
  findings: readonly IFrmFinding[];
  isDraft: boolean;
  isVariablesExpanded: boolean;
  onSelect(template: IEmailTemplate): void;
  onChange(changes: Partial<IEmailTemplate>): void;
  onToggleVariables(): void;
}

export const EmailTemplateMetadataCard: React.FC<IEmailTemplateMetadataCardProps> = ({
  templates,
  selected,
  findings,
  isDraft,
  isVariablesExpanded,
  onSelect,
  onChange,
  onToggleVariables,
}) => {
  const selectedIdentity = selected ? getEmailTemplateKey(selected) : undefined;
  const selectableTemplates = selected
    ? [selected, ...templates.filter((template) =>
      getEmailTemplateKey(template) !== selectedIdentity)]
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
  const scopeType = selected?.scope?.type || "Default";
  const errorFor = (fieldCode: string): string | undefined => findings
    .find((finding) => finding.fieldCode === fieldCode)?.message;

  return (
    <div className={styles.metadataCard} aria-labelledby="email-template-metadata-title">
      <div className={styles.metadataCardHeader}>
        <div>
          <h2 id="email-template-metadata-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Icon iconName="Mail" style={{ color: "#0078d4" }} />
            Thông tin mẫu email
          </h2>
          <p>Chọn mẫu và xác định phạm vi áp dụng trước khi soạn nội dung.</p>
        </div>
      </div>
      <div className={styles.metadataRow}>
        <div className={styles.templateSelectField}>
          <Dropdown
            label="Loại mẫu email"
            options={options}
            selectedKey={selectedIdentity}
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
            options={scopeOptions}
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
                scope: { type: scopeType, valueKey: value || "" },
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
          onClick={onToggleVariables}
        />
      </div>
    </div>
  );
};
