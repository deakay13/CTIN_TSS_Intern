import * as React from "react";
import {
  Dropdown,
  type IDropdownOption,
  Panel,
  PanelType,
  PrimaryButton,
  DefaultButton,
  TextField,
} from "@fluentui/react";
import {
  FORM_SCOPE_TYPES,
  FORM_TEMPLATE_ACTIONS,
  type FormScopeType,
  type FormTemplateAction,
  type IFormTemplateVersion,
} from "../../models/formTemplate";
import styles from "../DynamicForms.module.scss";
import {
  getFormActionLabel,
  getFormScopeLabel,
} from "../frmUiLabels";

const ACTION_OPTIONS: IDropdownOption[] =
  FORM_TEMPLATE_ACTIONS.map((action) => ({
    key: action,
    text: getFormActionLabel(action),
  }));
const SCOPE_OPTIONS: IDropdownOption[] =
  FORM_SCOPE_TYPES.map((scope) => ({
    key: scope,
    text: getFormScopeLabel(scope),
  }));

export interface IFormTemplateDraftPanelProps {
  open: boolean;
  isSaving?: boolean;
  onDismiss(): void;
  onCreate(draft: IFormTemplateVersion): void;
}

export const FormTemplateDraftPanel: React.FC<IFormTemplateDraftPanelProps> = ({
  open,
  isSaving,
  onDismiss,
  onCreate,
}) => {
  const [templateCode, setTemplateCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [action, setAction] = React.useState<FormTemplateAction>("Close");
  const [scopeType, setScopeType] = React.useState<FormScopeType>("Default");
  const [scopeValueKey, setScopeValueKey] = React.useState("");
  const [priority, setPriority] = React.useState("100");

  const create = (): void => {
    onCreate({
      templateCode: templateCode.trim().toUpperCase(),
      name: name.trim(),
      action,
      scope: {
        type: scopeType,
        valueKey: scopeType === "Default" ? undefined : scopeValueKey.trim(),
      },
      priority: Number(priority),
      version: 1,
      status: "Draft",
    });
  };

  return (
    <Panel
      isOpen={open}
      onDismiss={onDismiss}
      type={PanelType.medium}
      headerText="Thêm mẫu biểu mẫu"
      closeButtonAriaLabel="Đóng"
    >
      <div className={styles.shell}>
        <TextField label="Mã mẫu" required value={templateCode} onChange={(_event, value) => setTemplateCode(value || "")} />
        <TextField label="Tên mẫu" required value={name} onChange={(_event, value) => setName(value || "")} />
        <Dropdown label="Thao tác" required options={ACTION_OPTIONS} selectedKey={action} onChange={(_event, option) => option && setAction(option.key as FormTemplateAction)} />
        <Dropdown label="Phạm vi áp dụng" required options={SCOPE_OPTIONS} selectedKey={scopeType} onChange={(_event, option) => option && setScopeType(option.key as FormScopeType)} />
        {scopeType !== "Default" && (
          <TextField label="Khóa giá trị phạm vi" required value={scopeValueKey} onChange={(_event, value) => setScopeValueKey(value || "")} />
        )}
        <TextField label="Độ ưu tiên" type="number" required value={priority} onChange={(_event, value) => setPriority(value || "")} />
        <div className={styles.actions}>
          <PrimaryButton text="Tạo bản nháp" onClick={create} disabled={isSaving} />
          <DefaultButton text="Hủy" onClick={onDismiss} disabled={isSaving} />
        </div>
      </div>
    </Panel>
  );
};
