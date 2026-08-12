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
import type { IFrmScopeCatalogPort } from "../../contracts/IFrmScopeCatalogPort";
import type { IFrmFinding } from "../../models/frmFinding";
import styles from "./EmailTemplateEditor.module.scss";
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
  scopeCatalogPort?: IFrmScopeCatalogPort;
  isDraft: boolean;
  isVariablesExpanded: boolean;
  onSelect(template: IEmailTemplate): void;
  onChange(changes: Partial<IEmailTemplate>): void;
  onToggleVariables(): void;
  onSearchTicket?(): void;
  isTicketSearchOpen?: boolean;
}

export const EmailTemplateMetadataCard: React.FC<IEmailTemplateMetadataCardProps> = ({
  templates,
  selected,
  findings,
  scopeCatalogPort,
  isDraft,
  isVariablesExpanded,
  onSelect,
  onChange,
  onToggleVariables,
  onSearchTicket,
  isTicketSearchOpen = false,
}) => {
  const selectedIdentity = selected ? getEmailTemplateKey(selected) : undefined;
  const selectableTemplates = selected
    ? [selected, ...templates.filter((template) =>
      getEmailTemplateKey(template) !== selectedIdentity)]
    : templates;
  const options: IDropdownOption[] = selectableTemplates.map((template) => ({
    key: getEmailTemplateKey(template),
    text: [
      template.name,
      getEmailTemplateTypeLabel(template.templateType),
      getFormScopeLabel(template.scope.type),
      template.scope.valueKey || "",
      getTemplateStatusLabel(template.status),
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

  React.useEffect(() => {
    if (!selected || !isDraft || scopeType === "Default") return;
    const currentValue = selected.scope.valueKey || "";
    if (scopeValueOptions.some((option) => String(option.key) === currentValue)) return;
    const firstOption = scopeValueOptions[0];
    if (firstOption) {
      onChange({
        scope: {
          type: scopeType,
          valueKey: String(firstOption.key),
        },
      });
    }
  }, [isDraft, onChange, scopeType, scopeValueOptions, selected]);

  return (
    <div className={styles.metadataCard} aria-labelledby="email-template-metadata-title">
      <div className={styles.metadataCardHeader}>
        <div>
          <h2 id="email-template-metadata-title" className={styles.sectionHeading}>
            <Icon iconName="Mail" />
            Thông tin mẫu email
          </h2>
          <p>Chọn mẫu và xác định phạm vi áp dụng trước khi soạn nội dung.</p>
        </div>
        {onSearchTicket && (
          <DefaultButton
            text="Tìm phiếu yêu cầu"
            iconProps={{ iconName: "Search" }}
            aria-expanded={isTicketSearchOpen}
            aria-controls="frm-email-ticket-search"
            onClick={onSearchTicket}
          />
        )}
      </div>
      <div className={styles.metadataRow} data-has-scope-value={scopeType !== "Default" ? "true" : "false"}>
        <div className={styles.templateSelectField}>
          <Dropdown
            label="Mẫu email"
            options={options}
            selectedKey={selectedIdentity}
            onChange={(_event, option) => {
              const next = selectableTemplates.find((template) =>
                getEmailTemplateKey(template) === option?.key);
              if (next) onSelect(next);
            }}
          />
        </div>
        <div className={styles.nameField}>
          <TextField
            label="Tên mẫu email"
            required
            value={selected?.name || ""}
            maxLength={255}
            readOnly={!isDraft}
            errorMessage={errorFor("TemplateEmailName")}
            onChange={(_event, value) => onChange({ name: value || "" })}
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
                  valueKey: undefined,
                },
              });
            }}
          />
        </div>
        {scopeType !== "Default" && (
          <div className={styles.valueKeyField}>
            {scopeValueOptions.length === 0 && selectedScopeValue ? (
              <TextField
                label="Giá trị phạm vi"
                required
                value={selectedScopeValue}
                readOnly
                disabled
                errorMessage={errorFor("ScopeValueKey")}
              />
            ) : (
              <Dropdown
                label="Giá trị phạm vi"
                required
                options={displayScopeValueOptions as IDropdownOption[]}
                selectedKey={selectedScopeValue || undefined}
                disabled={!isDraft || scopeValueOptions.length === 0}
                errorMessage={errorFor("ScopeValueKey")}
                onChange={(_event, option) => {
                  if (!option) return;
                  onChange({
                    scope: { type: scopeType, valueKey: String(option.key) },
                  });
                }}
              />
            )}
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
        <div className={styles.idField}>
          <TextField
            label="ID SharePoint"
            value={selected?.id ? `#${selected.id}` : "Chưa lưu"}
            readOnly
          />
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
