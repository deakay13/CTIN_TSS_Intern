import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
} from "@fluentui/react";
import {
  EMAIL_TEMPLATE_TYPES,
  type EmailTemplateType,
} from "../../models/emailTemplate";
import {
  FORM_SCOPE_TYPES,
  type FormScopeType,
  type IFormTemplateScope,
} from "../../models/formTemplate";
import type { IFrmScopeCatalogPort } from "../../contracts/IFrmScopeCatalogPort";
import styles from "./EmailTemplateEditor.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import { getEmailTemplateTypeLabel, getFormScopeLabel } from "../frmUiLabels";
import { useScopeCatalogOptions } from "../FormTemplateCatalog/useScopeCatalogOptions";

const EMAIL_TYPE_OPTIONS: IDropdownOption[] = EMAIL_TEMPLATE_TYPES.map((type) => ({
  key: type,
  text: getEmailTemplateTypeLabel(type),
}));

const SCOPE_OPTIONS: IDropdownOption[] = FORM_SCOPE_TYPES.map((scope) => ({
  key: scope,
  text: getFormScopeLabel(scope),
}));

export interface IEmailTemplateStartDraftProps {
  scopeCatalogPort?: IFrmScopeCatalogPort;
  onCancel(): void;
  onStart(templateType: EmailTemplateType, scope: IFormTemplateScope): void;
}

export const EmailTemplateStartDraft: React.FC<IEmailTemplateStartDraftProps> = ({
  scopeCatalogPort,
  onCancel,
  onStart,
}) => {
  const [templateType, setTemplateType] =
    React.useState<EmailTemplateType>("Acknowledgement");
  const [scopeType, setScopeType] = React.useState<FormScopeType>("Default");
  const [scopeValueKey, setScopeValueKey] = React.useState("");
  const [scopeValueError, setScopeValueError] = React.useState<string>();
  const scopeValueOptions = useScopeCatalogOptions(scopeType, scopeCatalogPort);

  React.useEffect(() => {
    if (scopeType === "Default") {
      setScopeValueKey("");
      return;
    }
    if (!scopeValueOptions.some((option) => String(option.key) === scopeValueKey)) {
      setScopeValueKey(String(scopeValueOptions[0]?.key || ""));
    }
  }, [scopeType, scopeValueKey, scopeValueOptions]);

  const start = (): void => {
    const normalizedValueKey = scopeValueKey.trim();
    if (scopeType !== "Default" && !normalizedValueKey) {
      setScopeValueError("Nhập giá trị phạm vi áp dụng.");
      return;
    }
    onStart(templateType, {
      type: scopeType,
      valueKey: scopeType === "Default" ? undefined : normalizedValueKey,
    });
  };

  return (
    <div
      id="frm-email-start-draft"
      className={styles.editorCard}
      role="region"
      aria-label="Tạo mẫu email"
    >
      <Dropdown
        label="Loại mẫu email"
        required
        options={EMAIL_TYPE_OPTIONS}
        selectedKey={templateType}
        onChange={(_event, option) =>
          option && setTemplateType(option.key as EmailTemplateType)}
      />
      <Dropdown
        label="Phạm vi áp dụng"
        required
        options={SCOPE_OPTIONS}
        selectedKey={scopeType}
        onChange={(_event, option) => {
          if (!option) return;
          const nextScopeType = option.key as FormScopeType;
          setScopeType(nextScopeType);
          setScopeValueError(undefined);
          setScopeValueKey("");
        }}
      />
      {scopeType !== "Default" && (
        <Dropdown
          label="Giá trị phạm vi"
          required
          options={scopeValueOptions as IDropdownOption[]}
          selectedKey={scopeValueKey || undefined}
          disabled={scopeValueOptions.length === 0}
          errorMessage={scopeValueError}
          onChange={(_event, option) => {
            setScopeValueKey(option ? String(option.key) : "");
            setScopeValueError(undefined);
          }}
        />
      )}
      <div className={mainStyles.actions}>
        <PrimaryButton text="Tiếp tục" onClick={start} />
        <DefaultButton text="Hủy" onClick={onCancel} />
      </div>
    </div>
  );
};
