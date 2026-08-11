import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";

import type {
  ISlaPolicyAdministrationRecord,
  ISlaWarningPolicyDefinition,
} from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaWarningActionLabel, slaWarningMilestoneLabel } from "../SlaUiLabels";
import styles from "./SlaForms.module.scss";

const MILESTONE_OPTIONS = [
  "Response", "Onsite", "Workaround", "Resolution",
].map((value) => ({ value, label: slaWarningMilestoneLabel(value) }));
const ACTION_OPTIONS = [
  "Warn", "EscalateL1", "EscalateL2", "EscalateL3", "Leadership",
].map((value) => ({ value, label: slaWarningActionLabel(value) }));

const emptyWarning = (): ISlaWarningPolicyDefinition => ({
  id: 0,
  slaDefinitionId: 0,
  milestone: "Response",
  thresholdPercent: 30,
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
  const [warning, setWarning] =
    React.useState<ISlaWarningPolicyDefinition>(emptyWarning);
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setWarning(seed ? { ...seed } : emptyWarning());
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
    recipients: [],
  };
  const threshold = candidate.thresholdPercent || 0;
  const valid = candidate.slaDefinitionId > 0 &&
    threshold > 0 &&
    threshold < 100;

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
      currentStep={0}
      description="Cấu hình cảnh báo, chuyển cấp và người nhận; hệ thống dùng khóa chống trùng để tránh gửi lặp."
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
              label="SLA đã phát hành"
              options={policies
                .filter((item) => item.status === "Published")
                .map((item) => ({
                  value: String(item.id),
                  label: `${item.code} · ${item.version}`,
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
              disabled={!!seed}
              label="Mốc SLA"
              options={MILESTONE_OPTIONS}
              required
              value={warning.milestone}
              onChange={(value) => updateWarning({
                milestone: value as ISlaWarningPolicyDefinition["milestone"],
              })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Ngưỡng và hành động</h3>
            <p>Khai báo tỷ lệ hoàn thành SLA và hành động khi chạm ngưỡng.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              label="Ngưỡng cảnh báo (%)"
              required
              type="number"
              value={String(warning.thresholdPercent || "")}
              onChange={(value) => updateWarning({
                thresholdPercent: Number(value),
              })}
            />
            <DropdownField
              label="Hành động"
              options={ACTION_OPTIONS}
              required
              value={warning.action}
              onChange={(value) => updateWarning({
                action: value as ISlaWarningPolicyDefinition["action"],
              })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Gửi tin</h3>
            <p>Người nhận và kênh gửi sẽ được xác định theo quy trình khi xử lý phiếu yêu cầu.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              disabled
              label="Người nhận"
              value="Được xác định theo quy trình ADM và phiếu yêu cầu"
            />
            <CustomTextField
              disabled
              label="Kênh gửi"
              value="Thư điện tử hoặc thông báo trong hệ thống"
            />
            <label className={styles.checkField}>
              <CustomCheckbox
                ariaLabel="Kích hoạt chính sách cảnh báo"
                checked={warning.isActive}
                onChange={(_, checked) => updateWarning({
                  isActive: !!checked,
                })}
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
