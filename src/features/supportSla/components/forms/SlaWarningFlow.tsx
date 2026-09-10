import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { MultiSelectDropdown } from "@core/ui";

import type {
  ISlaPolicyAdministrationRecord,
  ISlaWarningPolicyDefinition,
  SlaWarningNotificationChannel,
  SlaWarningRecipientTarget,
} from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import {
  slaWarningActionLabel,
  slaWarningMilestoneLabel,
  slaWarningRecipientTargetLabel,
} from "../SlaUiLabels";
import styles from "../../styles/SlaForms.module.scss";

const MILESTONE_OPTIONS = ["Response", "Onsite", "Workaround", "Resolution"]
  .map((value) => ({ value, label: slaWarningMilestoneLabel(value) }));
const ACTION_OPTIONS = ["Warn", "L1", "L2", "L3", "Leadership"]
  .map((value) => ({ value, label: slaWarningActionLabel(value) }));
const CHANNEL_OPTIONS = [
  { value: "Email", label: "Thư điện tử" },
  { value: "Teams", label: "Microsoft Teams (chưa cấu hình)", disabled: true },
];
const RECIPIENT_OPTIONS = (["Assignee", "TeamLead", "TicketCreator"] as const).map((value) => ({
  value,
  label: slaWarningRecipientTargetLabel(value),
  subtitle: value === "Assignee"
    ? "Người xử lý chính của ticket"
    : value === "TeamLead"
      ? "Trưởng nhóm active của team đang xử lý ticket"
      : "Người đã tạo case/ticket",
}));

const emptyWarning = (): ISlaWarningPolicyDefinition => ({
  id: 0,
  slaDefinitionId: 0,
  milestone: "Response",
  thresholdMinutes: 10,
  action: "Warn",
  recipientTargets: ["Assignee", "TeamLead"],
  notificationChannels: ["Email"],
  isActive: true,
  warningKey: "",
});

export const SlaWarningFlow: React.FC<{
  open: boolean;
  seed?: ISlaWarningPolicyDefinition;
  policies: readonly ISlaPolicyAdministrationRecord[];
  onCancel: () => void;
  onSave: (warning: ISlaWarningPolicyDefinition) => Promise<boolean>;
}> = ({ open, seed, policies, onCancel, onSave }) => {
  const [warning, setWarning] = React.useState<ISlaWarningPolicyDefinition>(emptyWarning);
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setWarning(seed ? {
      ...seed,
      recipientTargets: seed.action === "Leadership"
        ? seed.recipientTargets.slice()
        : seed.recipientTargets.filter((target) => target !== "Leadership"),
      notificationChannels: seed.notificationChannels.length
        ? [seed.notificationChannels[0]]
        : [],
    } : emptyWarning());
    setIsDirty(false);
    setAttemptedSubmit(false);
  }, [open, seed]);

  const updateWarning = (patch: Partial<ISlaWarningPolicyDefinition>): void => {
    setWarning((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };
  const thresholdValid = Number.isInteger(warning.thresholdMinutes) && warning.thresholdMinutes > 0;
  const leadershipTargetMissing = warning.action === "Leadership" &&
    warning.recipientTargets.indexOf("Leadership") < 0;
  const leadershipTargetNotAllowed = warning.action !== "Leadership" &&
    warning.recipientTargets.indexOf("Leadership") >= 0;
  const valid = warning.slaDefinitionId > 0 && thresholdValid &&
    warning.recipientTargets.length > 0 && !leadershipTargetMissing && !leadershipTargetNotAllowed &&
    warning.notificationChannels.length === 1;

  const submit = async (): Promise<void> => {
    setAttemptedSubmit(true);
    if (!valid) return;
    setIsSubmitting(true);
    try {
      if (await onSave(warning)) {
        setIsDirty(false);
        onCancel();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SlaFlowShell
      canContinue
      currentStep={0}
      description="Thiết lập ngưỡng, hành động, đối tượng nhận cảnh báo và kênh gửi."
      flowId="SLA-FL-05"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={() => undefined}
      onSubmit={() => { void submit(); }}
      open={open}
      singlePage
      steps={[]}
      submitLabel={seed ? "Cập nhật" : "Tạo cảnh báo"}
      title={seed ? "Chỉnh sửa chính sách cảnh báo" : "Tạo chính sách cảnh báo"}
    >
      <div className={styles.formSections}>
        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Mục tiêu SLA</h3>
            <p>Chọn SLA đã phát hành và mốc thời gian cần theo dõi.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              disabled={!!seed}
              error={(attemptedSubmit || isDirty) && warning.slaDefinitionId <= 0 ? "Vui lòng chọn SLA." : undefined}
              label="SLA đã phát hành"
              options={policies.filter((item) => item.status === "Published").map((item) => ({
                value: String(item.id), label: `${item.code} — Phiên bản ${item.revisionLabel}`,
              }))}
              required searchable
              value={warning.slaDefinitionId ? String(warning.slaDefinitionId) : ""}
              onChange={(value) => updateWarning({ slaDefinitionId: Number(value) })}
            />
            <DropdownField
              disabled={!!seed}
              label="Mốc SLA"
              options={MILESTONE_OPTIONS}
              required value={warning.milestone}
              onChange={(value) => updateWarning({ milestone: value as ISlaWarningPolicyDefinition["milestone"] })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Ngưỡng và hành động</h3>
            <p>Thiết lập số phút đã trôi qua kể từ khi bắt đầu mốc SLA.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              error={(attemptedSubmit || isDirty) && !thresholdValid
                ? "Nhập số phút nguyên dương."
                : undefined}
              label="Cảnh báo sau khi bắt đầu (phút)"
              required type="number"
              value={String(warning.thresholdMinutes)}
              onChange={(value) => updateWarning({ thresholdMinutes: Number(value) })}
            />
            <DropdownField
              label="Hành động"
              options={ACTION_OPTIONS}
              required value={warning.action}
              onChange={(value) => {
                const action = value as ISlaWarningPolicyDefinition["action"];
                const withoutLeadership = warning.recipientTargets.filter((target) => target !== "Leadership");
                updateWarning({
                  action,
                  recipientTargets: action === "Leadership"
                    ? withoutLeadership.concat("Leadership")
                    : withoutLeadership,
                });
              }}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Người nhận và kênh gửi</h3>
            <p>Người nhận cụ thể được xác định theo người xử lý và nhóm đang đảm nhận ticket.</p>
          </div>
          <div className={styles.formGrid}>
            <MultiSelectDropdown
              error={(attemptedSubmit || isDirty) && !warning.recipientTargets.length
                ? "Chọn ít nhất một đối tượng nhận cảnh báo."
                : (attemptedSubmit || isDirty) && leadershipTargetMissing
                  ? "Cảnh báo cấp Lãnh đạo phải chọn đối tượng Lãnh đạo."
                  : (attemptedSubmit || isDirty) && leadershipTargetNotAllowed
                    ? "Đối tượng Lãnh đạo chỉ dùng cho hành động chuyển cấp Lãnh đạo."
                  : undefined}
              label="Người tiếp nhận"
              multiple options={RECIPIENT_OPTIONS.slice()}
              placeholder="Chọn đối tượng nhận cảnh báo"
              required
              value={warning.recipientTargets.slice()}
              onChange={(value) => {
                const selected = Array.isArray(value) ? value : value ? [value] : [];
                updateWarning({
                  recipientTargets: selected as SlaWarningRecipientTarget[],
                });
              }}
            />
            <DropdownField
              error={(attemptedSubmit || isDirty) && warning.notificationChannels.length !== 1 ? "Chọn một kênh gửi." : undefined}
              label="Kênh gửi"
              options={CHANNEL_OPTIONS}
              required
              value={warning.notificationChannels[0] || ""}
              onChange={(value) => updateWarning({
                notificationChannels: value
                  ? [value as SlaWarningNotificationChannel]
                  : [],
              })}
            />
            <label className={styles.checkField}>
              <CustomCheckbox
                ariaLabel="Kích hoạt chính sách cảnh báo"
                checked={warning.isActive}
                onChange={(_, checked) => updateWarning({ isActive: !!checked })}
              />
              Kích hoạt chính sách
            </label>
          </div>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default SlaWarningFlow;
