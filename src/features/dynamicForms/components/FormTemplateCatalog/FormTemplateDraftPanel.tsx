import * as React from "react";
import {
  Dropdown,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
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
  type IFormTemplateDraftInput,
} from "../../models/formTemplate";
import type { IFrmFinding } from "../../models/frmFinding";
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
    disabled: scope === "TicketType",
  }));

export interface IFormTemplateDraftPanelProps {
  open: boolean;
  isSaving?: boolean;
  error?: string;
  findings?: readonly IFrmFinding[];
  onDismiss(): void;
  onDismissError?(): void;
  onClearFindings?(): void;
  onCreate(draft: IFormTemplateDraftInput): void;
}

const toIsoDate = (value: string): string | undefined =>
  value ? new Date(value).toISOString() : undefined;

export const FormTemplateDraftPanel: React.FC<IFormTemplateDraftPanelProps> = ({
  open,
  isSaving,
  error,
  findings = [],
  onDismiss,
  onDismissError,
  onClearFindings,
  onCreate,
}) => {
  const [templateCode, setTemplateCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [action, setAction] = React.useState<FormTemplateAction>("Close");
  const [scopeType, setScopeType] = React.useState<FormScopeType>("Default");
  const [scopeValueKey, setScopeValueKey] = React.useState("");
  const [priority, setPriority] = React.useState("100");
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [effectiveTo, setEffectiveTo] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setTemplateCode("");
    setName("");
    setAction("Close");
    setScopeType("Default");
    setScopeValueKey("");
    setPriority("100");
    setEffectiveFrom("");
    setEffectiveTo("");
  }, [open]);

  const dismiss = (): void => {
    onClearFindings?.();
    onDismissError?.();
    onDismiss();
  };

  const clearMessages = (): void => {
    onClearFindings?.();
    onDismissError?.();
  };

  const getFindingMessage = (fieldCode: string): string | undefined =>
    findings.find((finding) =>
      finding.severity === "blocking" && finding.fieldCode === fieldCode)?.message;

  const create = (): void => {
    onCreate({
      templateCode,
      name,
      action,
      scope: {
        type: scopeType,
        valueKey: scopeType === "Default" ? undefined : scopeValueKey,
      },
      priority: Number(priority),
      effectiveFrom: toIsoDate(effectiveFrom),
      effectiveTo: toIsoDate(effectiveTo),
    });
  };

  return (
    <Panel
      isOpen={open}
      onDismiss={dismiss}
      type={PanelType.medium}
      headerText="Thêm mẫu biểu mẫu"
      closeButtonAriaLabel="Đóng"
    >
      <div className={styles.shell}>
        {error && (
          <MessageBar
            messageBarType={MessageBarType.error}
            onDismiss={onDismissError}
            dismissButtonAriaLabel="Đóng thông báo lỗi"
          >
            {error}
          </MessageBar>
        )}
        <TextField
          label="Mã mẫu"
          required
          value={templateCode}
          errorMessage={getFindingMessage("TemplateCode")}
          onChange={(_event, value) => {
            setTemplateCode(value || "");
            clearMessages();
          }}
        />
        <TextField
          label="Hiệu lực từ"
          type="datetime-local"
          value={effectiveFrom}
          errorMessage={getFindingMessage("EffectiveFrom")}
          onChange={(_event, value) => {
            setEffectiveFrom(value || "");
            clearMessages();
          }}
        />
        <TextField
          label="Hiệu lực đến"
          type="datetime-local"
          value={effectiveTo}
          errorMessage={getFindingMessage("EffectiveTo")}
          onChange={(_event, value) => {
            setEffectiveTo(value || "");
            clearMessages();
          }}
        />
        <TextField
          label="Tên mẫu"
          required
          value={name}
          errorMessage={getFindingMessage("Title")}
          onChange={(_event, value) => {
            setName(value || "");
            clearMessages();
          }}
        />
        <Dropdown
          label="Thao tác"
          required
          options={ACTION_OPTIONS}
          selectedKey={action}
          onChange={(_event, option) => {
            if (!option) return;
            setAction(option.key as FormTemplateAction);
            clearMessages();
          }}
        />
        <Dropdown
          label="Phạm vi áp dụng"
          required
          options={SCOPE_OPTIONS}
          selectedKey={scopeType}
          onChange={(_event, option) => {
            if (!option) return;
            const nextScope = option.key as FormScopeType;
            setScopeType(nextScope);
            if (nextScope === "Default") setScopeValueKey("");
            clearMessages();
          }}
        />
        {scopeType !== "Default" && (
          <TextField
            label="Giá trị phạm vi"
            required
            value={scopeValueKey}
            errorMessage={getFindingMessage("ScopeValueKey")}
            onChange={(_event, value) => {
              setScopeValueKey(value || "");
              clearMessages();
            }}
          />
        )}
        <TextField
          label="Độ ưu tiên"
          type="number"
          required
          min={0}
          value={priority}
          errorMessage={getFindingMessage("Priority")}
          onChange={(_event, value) => {
            setPriority(value || "");
            clearMessages();
          }}
        />
        <div className={styles.actions}>
          <PrimaryButton
            text={isSaving ? "Đang tạo..." : "Tạo bản nháp"}
            onClick={create}
            disabled={isSaving}
          />
          <DefaultButton text="Hủy" onClick={dismiss} disabled={isSaving} />
        </div>
      </div>
    </Panel>
  );
};
