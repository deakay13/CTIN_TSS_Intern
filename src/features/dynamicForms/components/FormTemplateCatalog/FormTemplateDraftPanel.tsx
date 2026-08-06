import * as React from "react";
import {
  DefaultButton,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
  Panel,
  PanelType,
  PrimaryButton,
} from "@fluentui/react";
import {
  FORM_SCOPE_TYPES,
  FORM_TEMPLATE_ACTIONS,
  type IFormTemplateDraftInput,
} from "../../models/formTemplate";
import type { IFrmFinding } from "../../models/frmFinding";
import type { IFrmScopeCatalogPort } from "../../contracts/IFrmScopeCatalogPort";
import {
  getFormActionLabel,
  getFormScopeLabel,
} from "../frmUiLabels";
import { useScopeCatalogOptions } from "./useScopeCatalogOptions";
import { useFormTemplateDraftState } from "./useFormTemplateDraftState";
import { FormTemplateDraftFields } from "./FormTemplateDraftFields";
import styles from "./FormTemplateDraftPanel.module.scss";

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
  scopeCatalogPort?: IFrmScopeCatalogPort;
  onDismiss(): void;
  onDismissError?(): void;
  onClearFindings?(): void;
  onCreate(draft: IFormTemplateDraftInput): void;
}

export const FormTemplateDraftPanel: React.FC<IFormTemplateDraftPanelProps> = ({
  open,
  isSaving,
  error,
  findings = [],
  scopeCatalogPort,
  onDismiss,
  onDismissError,
  onClearFindings,
  onCreate,
}) => {
  const {
    templateCode,
    setTemplateCode,
    name,
    setName,
    action,
    setAction,
    scopeType,
    setScopeType,
    scopeValueKey,
    setScopeValueKey,
    priority,
    setPriority,
    effectiveFrom,
    setEffectiveFrom,
    effectiveTo,
    setEffectiveTo,
    clearMessages,
    getFindingMessage,
    handleSubmit,
  } = useFormTemplateDraftState({
    open,
    findings,
    onDismissError,
    onClearFindings,
    onCreate,
  });

  const scopeValueOptions = useScopeCatalogOptions(
    scopeType,
    scopeCatalogPort,
    setScopeValueKey,
  );

  const dismiss = (): void => {
    onClearFindings?.();
    onDismissError?.();
    onDismiss();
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

        <FormTemplateDraftFields
          templateCode={templateCode}
          setTemplateCode={setTemplateCode}
          name={name}
          setName={setName}
          action={action}
          setAction={setAction}
          scopeType={scopeType}
          setScopeType={setScopeType}
          scopeValueKey={scopeValueKey}
          setScopeValueKey={setScopeValueKey}
          priority={priority}
          setPriority={setPriority}
          effectiveFrom={effectiveFrom}
          setEffectiveFrom={setEffectiveFrom}
          effectiveTo={effectiveTo}
          setEffectiveTo={setEffectiveTo}
          actionOptions={ACTION_OPTIONS}
          scopeOptions={SCOPE_OPTIONS}
          scopeValueOptions={scopeValueOptions}
          clearMessages={clearMessages}
          getFindingMessage={getFindingMessage}
        />

        <div className={styles.actionsRow}>
          <PrimaryButton
            text={isSaving ? "Đang tạo..." : "Tạo bản nháp"}
            iconProps={{ iconName: "Add" }}
            onClick={handleSubmit}
            disabled={isSaving}
          />
          <DefaultButton text="Hủy" onClick={dismiss} disabled={isSaving} />
        </div>
      </div>
    </Panel>
  );
};
