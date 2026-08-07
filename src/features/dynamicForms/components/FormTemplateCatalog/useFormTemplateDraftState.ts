import * as React from "react";
import type {
  FormScopeType,
  FormTemplateAction,
  IFormTemplateDraftInput,
} from "../../models/formTemplate";
import type { IFrmFinding } from "../../models/frmFinding";

export interface IFormTemplateDraftStateOptions {
  open: boolean;
  findings?: readonly IFrmFinding[];
  onDismissError?(): void;
  onClearFindings?(): void;
  onCreate(draft: IFormTemplateDraftInput): void;
}

const toIsoDate = (value: string): string | undefined =>
  value ? new Date(value).toISOString() : undefined;

export function useFormTemplateDraftState({
  open,
  findings = [],
  onDismissError,
  onClearFindings,
  onCreate,
}: IFormTemplateDraftStateOptions) {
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

  const clearMessages = React.useCallback((): void => {
    onClearFindings?.();
    onDismissError?.();
  }, [onClearFindings, onDismissError]);

  const getFindingMessage = React.useCallback(
    (fieldCode: string): string | undefined =>
      findings.find(
        (finding) => finding.severity === "blocking" && finding.fieldCode === fieldCode
      )?.message,
    [findings]
  );

  const handleSubmit = React.useCallback((): void => {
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
  }, [
    templateCode,
    name,
    action,
    scopeType,
    scopeValueKey,
    priority,
    effectiveFrom,
    effectiveTo,
    onCreate,
  ]);

  return {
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
  };
}
