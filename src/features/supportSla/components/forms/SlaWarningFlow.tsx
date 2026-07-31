import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";

import type {
  ISlaPolicyAdministrationRecord,
  ISlaWarningPolicyDefinition,
} from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import styles from "./SlaForms.module.scss";

const MILESTONE_OPTIONS = [
  "Response", "Onsite", "Workaround", "Resolution",
].map((value) => ({ value, label: value }));
const ACTION_OPTIONS = [
  "Warn", "EscalateL1", "EscalateL2", "EscalateL3", "Leadership",
].map((value) => ({ value, label: value }));
const THRESHOLD_MODE_OPTIONS = [
  { value: "percent", label: "Phần trăm thời gian" },
  { value: "minutes", label: "Số phút còn lại" },
];

const emptyWarning = (): ISlaWarningPolicyDefinition => ({
  id: 0,
  slaDefinitionId: 0,
  milestone: "Response",
  thresholdPercent: 70,
  action: "Warn",
  recipients: [],
  isActive: true,
});

export const SlaWarningFlow: React.FC<{
  open: boolean;
  seed?: ISlaWarningPolicyDefinition;
  policies: readonly ISlaPolicyAdministrationRecord[];
  onCancel: () => void;
  onSave: (warning: ISlaWarningPolicyDefinition) => Promise<boolean>;
}> = ({ open, seed, policies, onCancel, onSave }) => {
  const [step, setStep] = React.useState(0);
  const [mode, setMode] = React.useState<"percent" | "minutes">("percent");
  const [warning, setWarning] =
    React.useState<ISlaWarningPolicyDefinition>(emptyWarning);
  const [recipients, setRecipients] = React.useState("");
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const next = seed ? { ...seed } : emptyWarning();
    setWarning(next);
    setRecipients(next.recipients.join(", "));
    setMode(next.thresholdMinutes !== undefined ? "minutes" : "percent");
    setStep(0);
    setIsDirty(false);
  }, [open, seed]);

  const updateWarning = (
    patch: Partial<ISlaWarningPolicyDefinition>,
  ): void => {
    setWarning((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };
  const candidate: ISlaWarningPolicyDefinition = {
    ...warning,
    recipients: recipients
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  };
  const valid = candidate.slaDefinitionId > 0 &&
    candidate.recipients.length > 0 &&
    (mode === "percent"
      ? (candidate.thresholdPercent || 0) > 0 &&
        (candidate.thresholdPercent || 0) < 100
      : (candidate.thresholdMinutes || 0) > 0);

  const submit = async (): Promise<void> => {
    setIsSubmitting(true);
    try {
      if (await onSave(candidate)) {
        setIsDirty(false);
        onCancel();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SlaFlowShell
      canContinue={valid}
      currentStep={step}
      description="Cấu hình warning/escalation và người nhận; delivery dùng idempotency key để tránh gửi trùng."
      flowId="SLA-FL-05"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={setStep}
      onSubmit={() => { void submit(); }}
      open={open}
      steps={[
        { id: "target", label: "Mốc SLA" },
        { id: "threshold", label: "Ngưỡng" },
        { id: "delivery", label: "Gửi tin" },
        { id: "review", label: "Xác nhận" },
      ]}
      submitLabel="Lưu warning"
      title={seed ? "Chỉnh sửa Warning Policy" : "Tạo Warning Policy"}
    >
      {step === 0 && (
        <div className={styles.formGrid}>
          <DropdownField
            label="SLA Published"
            options={policies
              .filter((item) => item.status === "Published")
              .map((item) => ({
                value: String(item.id),
                label: `${item.code} · v${item.version}`,
              }))}
            required
            searchable
            value={warning.slaDefinitionId
              ? String(warning.slaDefinitionId)
              : ""}
            onChange={(value) => updateWarning({
              slaDefinitionId: Number(value),
            })}
          />
          <DropdownField
            label="Milestone"
            options={MILESTONE_OPTIONS}
            required
            value={warning.milestone}
            onChange={(value) => updateWarning({
              milestone: value as ISlaWarningPolicyDefinition["milestone"],
            })}
          />
        </div>
      )}

      {step === 1 && (
        <div className={styles.formGrid}>
          <DropdownField
            label="Loại ngưỡng"
            options={THRESHOLD_MODE_OPTIONS}
            value={mode}
            onChange={(value) => {
              const next = value as typeof mode;
              setMode(next);
              updateWarning({
                thresholdPercent: next === "percent" ? 70 : undefined,
                thresholdMinutes: next === "minutes" ? 30 : undefined,
              });
            }}
          />
          {mode === "percent" ? (
            <CustomTextField
              label="Ngưỡng (%)"
              required
              type="number"
              value={String(warning.thresholdPercent || "")}
              onChange={(value) => updateWarning({
                thresholdPercent: Number(value),
              })}
            />
          ) : (
            <CustomTextField
              label="Số phút còn lại"
              required
              type="number"
              value={String(warning.thresholdMinutes || "")}
              onChange={(value) => updateWarning({
                thresholdMinutes: Number(value),
              })}
            />
          )}
          <DropdownField
            label="Action"
            options={ACTION_OPTIONS}
            required
            value={warning.action}
            onChange={(value) => updateWarning({
              action: value as ISlaWarningPolicyDefinition["action"],
            })}
          />
        </div>
      )}

      {step === 2 && (
        <div className={styles.formGrid}>
          <CustomTextField
            label="Recipients"
            multiline
            required
            rows={4}
            value={recipients}
            onChange={(value) => {
              setRecipients(value);
              setIsDirty(true);
            }}
          />
          <CustomTextField
            disabled
            label="Channel"
            value="Email / in-app qua notification adapter"
          />
          <label className={styles.checkField}>
            <CustomCheckbox
              ariaLabel="Kích hoạt warning rule"
              checked={warning.isActive}
              onChange={(_, checked) => updateWarning({
                isActive: !!checked,
              })}
            />
            Kích hoạt rule
          </label>
          <InlineAlert
            message="Mỗi lần gửi sinh idempotency key theo ticket, target, action và threshold. Channel đang chờ schema live."
            type="info"
          />
        </div>
      )}

      {step === 3 && (
        <SlaReviewGrid items={[
          {
            label: "SLA / milestone",
            value: `${policies.find((item) =>
              item.id === candidate.slaDefinitionId)?.code || "—"} / ${candidate.milestone}`,
          },
          {
            label: "Ngưỡng",
            value: candidate.thresholdPercent
              ? `${candidate.thresholdPercent}%`
              : `${candidate.thresholdMinutes} phút`,
          },
          { label: "Action", value: candidate.action },
          { label: "Recipients", value: candidate.recipients.join(", ") },
          {
            label: "Trạng thái",
            value: candidate.isActive ? "Active" : "Inactive",
          },
        ]} />
      )}
    </SlaFlowShell>
  );
};

export default SlaWarningFlow;
