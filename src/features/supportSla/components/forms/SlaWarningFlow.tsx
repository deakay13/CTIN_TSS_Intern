import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { MultiSelectDropdown } from "@core/ui";

import type {
  ISlaPolicyAdministrationRecord,
  ISlaRecipientPermissionSetReference,
  ISlaWarningPolicyDefinition,
  SlaWarningNotificationChannel,
} from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaWarningActionLabel, slaWarningMilestoneLabel } from "../SlaUiLabels";
import styles from "./SlaForms.module.scss";

const MILESTONE_OPTIONS = ["Response", "Onsite", "Workaround", "Resolution"]
  .map((value) => ({ value, label: slaWarningMilestoneLabel(value) }));
const ACTION_OPTIONS = ["Warn", "L1", "L2", "L3", "Leadership"]
  .map((value) => ({ value, label: slaWarningActionLabel(value) }));
const THRESHOLD_OPTIONS = [
  { value: "Minutes", label: "Phút đã trôi qua" },
  { value: "Days", label: "Ngày đã trôi qua" },
  { value: "Percent", label: "Phần trăm thời gian SLA" },
];
const CHANNEL_OPTIONS = [
  { value: "Email", label: "Thư điện tử" },
  { value: "Teams", label: "Microsoft Teams" },
];

const emptyWarning = (): ISlaWarningPolicyDefinition => ({
  id: 0,
  slaDefinitionId: 0,
  milestone: "Response",
  thresholdType: "Minutes",
  thresholdValue: 10,
  action: "Warn",
  recipientPermissionSets: [],
  notificationChannels: ["Email"],
  isActive: true,
  warningKey: "",
});

export const SlaWarningFlow: React.FC<{
  open: boolean;
  seed?: ISlaWarningPolicyDefinition;
  policies: readonly ISlaPolicyAdministrationRecord[];
  permissionSets: readonly ISlaRecipientPermissionSetReference[];
  onCancel: () => void;
  onSave: (warning: ISlaWarningPolicyDefinition) => Promise<boolean>;
}> = ({ open, seed, policies, permissionSets, onCancel, onSave }) => {
  const [warning, setWarning] = React.useState<ISlaWarningPolicyDefinition>(emptyWarning);
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setWarning(seed ? {
      ...seed,
      recipientPermissionSets: seed.recipientPermissionSets.map((item) => ({ ...item })),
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
  const thresholdValid = warning.thresholdValue > 0 &&
    (warning.thresholdType !== "Percent" || warning.thresholdValue <= 100);
  const valid = warning.slaDefinitionId > 0 && thresholdValid &&
    warning.recipientPermissionSets.length > 0 && warning.notificationChannels.length === 1;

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
      canContinue={valid}
      currentStep={0}
      description="Thiết lập ngưỡng, hành động, nhóm quyền ADM nhận cảnh báo và kênh gửi."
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
            <p>Thiết lập thời điểm cảnh báo theo phút, ngày hoặc phần trăm thời gian SLA đã trôi qua.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              label="Loại ngưỡng"
              options={THRESHOLD_OPTIONS}
              required value={warning.thresholdType}
              onChange={(value) => updateWarning({
                thresholdType: value as ISlaWarningPolicyDefinition["thresholdType"],
              })}
            />
            <CustomTextField
              error={(attemptedSubmit || isDirty) && !thresholdValid
                ? warning.thresholdType === "Percent"
                  ? "Nhập giá trị từ 1 đến 100."
                  : "Nhập giá trị lớn hơn 0."
                : undefined}
              label={warning.thresholdType === "Percent"
                ? "Ngưỡng cảnh báo (%)"
                : warning.thresholdType === "Days" ? "Số ngày đã trôi qua" : "Số phút đã trôi qua"}
              required type="number"
              value={String(warning.thresholdValue)}
              onChange={(value) => updateWarning({ thresholdValue: Number(value) })}
            />
            <DropdownField
              label="Hành động"
              options={ACTION_OPTIONS}
              required value={warning.action}
              onChange={(value) => updateWarning({ action: value as ISlaWarningPolicyDefinition["action"] })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Người nhận và kênh gửi</h3>
            <p>Người nhận được phân giải từ nhóm quyền và phạm vi dữ liệu đã cấu hình trong ADM.</p>
          </div>
          <div className={styles.formGrid}>
            <MultiSelectDropdown
              error={(attemptedSubmit || isDirty) && !warning.recipientPermissionSets.length ? "Chọn ít nhất một nhóm quyền ADM." : undefined}
              label="Người tiếp nhận"
              multiple options={permissionSets.map((item) => ({
                value: String(item.id), label: item.title, subtitle: item.code,
              }))}
              placeholder="Chọn nhóm quyền ADM"
              required showSelectAll
              value={warning.recipientPermissionSets.map((item) => String(item.id))}
              onChange={(value) => {
                const selected = Array.isArray(value) ? value : value ? [value] : [];
                updateWarning({
                  recipientPermissionSets: permissionSets.filter((item) => selected.indexOf(String(item.id)) >= 0),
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
