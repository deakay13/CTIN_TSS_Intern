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
    disabled: scope === "TicketType",
  }));

export interface IFormTemplateDraftPanelProps {
  open: boolean;
  isSaving?: boolean;
  error?: string;
  onDismiss(): void;
  onDismissError?(): void;
  onCreate(draft: IFormTemplateVersion): void;
}

interface IFormTemplateDraftErrors {
  templateCode?: string;
  name?: string;
  scopeValueKey?: string;
  priority?: string;
  effectivePeriod?: string;
}

const toIsoDate = (value: string): string | undefined =>
  value ? new Date(value).toISOString() : undefined;

export const FormTemplateDraftPanel: React.FC<IFormTemplateDraftPanelProps> = ({
  open,
  isSaving,
  error,
  onDismiss,
  onDismissError,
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
  const [errors, setErrors] = React.useState<IFormTemplateDraftErrors>({});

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
    setErrors({});
  }, [open]);

  const dismiss = (): void => {
    setErrors({});
    onDismissError?.();
    onDismiss();
  };

  const clearExternalError = (): void => {
    onDismissError?.();
  };

  const create = (): void => {
    const nextErrors: IFormTemplateDraftErrors = {};
    const normalizedCode = templateCode.trim().toUpperCase();
    const normalizedName = name.trim();
    const normalizedScopeValue = scopeValueKey.trim();
    const numericPriority = Number(priority);

    if (!normalizedCode) {
      nextErrors.templateCode = "Nhập mã mẫu.";
    } else if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(normalizedCode)) {
      nextErrors.templateCode =
        "Chỉ dùng chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.";
    }
    if (!normalizedName) {
      nextErrors.name = "Nhập tên mẫu.";
    }
    if (scopeType !== "Default" && !normalizedScopeValue) {
      nextErrors.scopeValueKey = `Chọn hoặc nhập giá trị cho phạm vi ${getFormScopeLabel(scopeType)}.`;
    }
    if (!priority.trim() || !Number.isFinite(numericPriority) || numericPriority < 0) {
      nextErrors.priority = "Độ ưu tiên phải là số lớn hơn hoặc bằng 0.";
    }
    if (effectiveFrom && effectiveTo &&
      new Date(effectiveFrom).getTime() > new Date(effectiveTo).getTime()) {
      nextErrors.effectivePeriod =
        "Hiệu lực từ không được muộn hơn Hiệu lực đến.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onCreate({
      templateCode: normalizedCode,
      name: normalizedName,
      action,
      scope: {
        type: scopeType,
        valueKey: scopeType === "Default" ? undefined : normalizedScopeValue,
      },
      priority: numericPriority,
      version: 1,
      status: "Draft",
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
          errorMessage={errors.templateCode}
          onChange={(_event, value) => {
            setTemplateCode(value || "");
            setErrors((current) => ({ ...current, templateCode: undefined }));
            clearExternalError();
          }}
        />
        <TextField
          label="Hiệu lực từ"
          type="datetime-local"
          value={effectiveFrom}
          errorMessage={errors.effectivePeriod}
          onChange={(_event, value) => {
            setEffectiveFrom(value || "");
            setErrors((current) => ({
              ...current,
              effectivePeriod: undefined,
            }));
            clearExternalError();
          }}
        />
        <TextField
          label="Hiệu lực đến"
          type="datetime-local"
          value={effectiveTo}
          onChange={(_event, value) => {
            setEffectiveTo(value || "");
            setErrors((current) => ({
              ...current,
              effectivePeriod: undefined,
            }));
            clearExternalError();
          }}
        />
        <TextField
          label="Tên mẫu"
          required
          value={name}
          errorMessage={errors.name}
          onChange={(_event, value) => {
            setName(value || "");
            setErrors((current) => ({ ...current, name: undefined }));
            clearExternalError();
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
            clearExternalError();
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
            setErrors((current) => ({ ...current, scopeValueKey: undefined }));
            clearExternalError();
          }}
        />
        {scopeType !== "Default" && (
          <TextField
            label="Giá trị phạm vi"
            required
            value={scopeValueKey}
            errorMessage={errors.scopeValueKey}
            onChange={(_event, value) => {
              setScopeValueKey(value || "");
              setErrors((current) => ({ ...current, scopeValueKey: undefined }));
              clearExternalError();
            }}
          />
        )}
        <TextField
          label="Độ ưu tiên"
          type="number"
          required
          min={0}
          value={priority}
          errorMessage={errors.priority}
          onChange={(_event, value) => {
            setPriority(value || "");
            setErrors((current) => ({ ...current, priority: undefined }));
            clearExternalError();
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
