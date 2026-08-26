import * as React from "react";

import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { ISlaProjectOption } from "../../models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaSeverityLabel } from "../SlaUiLabels";
import styles from "../../styles/SlaForms.module.scss";

const TODAY = (): string => new Date().toISOString().slice(0, 10);

const emptyMapping = (): ISlaProjectSlaMapping => ({
  id: 0,
  projectId: 0,
  severity: "Medium",
  slaDefinitionId: 0,
  priority: 100,
  effectiveFrom: TODAY(),
});

export const SlaMappingFlow: React.FC<{
  open: boolean;
  seed?: ISlaProjectSlaMapping;
  policies: readonly ISlaPolicyAdministrationRecord[];
  projects: readonly ISlaProjectOption[];
  severityOptions: readonly string[];
  onCancel: () => void;
  onSave: (mapping: ISlaProjectSlaMapping) => Promise<boolean>;
}> = ({ open, seed, policies, projects, severityOptions, onCancel, onSave }) => {
  const [mapping, setMapping] = React.useState<ISlaProjectSlaMapping>(
    emptyMapping,
  );
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);

  const published = policies.filter((policy) =>
    policy.status === "Published" &&
    policy.effectiveFrom.slice(0, 10) <= TODAY() &&
    (!policy.effectiveTo || policy.effectiveTo.slice(0, 10) > TODAY()));
  const eligiblePolicies = published.filter((policy) =>
    !mapping.severity || policy.severity === mapping.severity);

  React.useEffect(() => {
    if (!open) return;
    setMapping(seed ? { ...seed } : emptyMapping());
    setIsDirty(false);
    setAttemptedSubmit(false);
  }, [open, seed]);

  const updateMapping = (
    patch: Partial<ISlaProjectSlaMapping>,
  ): void => {
    setMapping((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const rangeError = mapping.effectiveTo &&
    mapping.effectiveTo <= mapping.effectiveFrom
    ? "Ngày kết thúc phải sau ngày bắt đầu."
    : undefined;
  const hasScope = mapping.projectId > 0 && !!mapping.severity;
  const hasRule = mapping.slaDefinitionId > 0 &&
    Number.isInteger(mapping.priority) && mapping.priority > 0 &&
    !!mapping.effectiveFrom &&
    !rangeError;
  const canSubmit = hasScope && hasRule;

  const submit = async (): Promise<void> => {
    setAttemptedSubmit(true);
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      if (await onSave(mapping)) {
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
      description="Liên kết dự án và mức độ nghiêm trọng với SLA đã phát hành theo thời gian hiệu lực."
      flowId="SLA-FL-02"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={() => undefined}
      onSubmit={() => { void submit(); }}
      open={open}
      singlePage
      steps={[]}
      submitLabel={seed ? "Cập nhật" : "Tạo liên kết"}
      title={seed ? "Chỉnh sửa liên kết dự án" : "Tạo liên kết dự án"}
    >
      <div className={styles.formSections}>
        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Phạm vi áp dụng</h3>
            <p>Chọn dự án và mức độ sự cố mà mapping này phục vụ.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              disabled={!!seed}
              label="Dự án"
              options={projects.map((project) => ({
                value: String(project.id),
                label: `${project.code} · ${project.name}`,
              }))}
              required
              searchable
              value={mapping.projectId ? String(mapping.projectId) : ""}
              error={attemptedSubmit && mapping.projectId <= 0 ? "Vui lòng chọn Dự án." : undefined}
              onChange={(value) => updateMapping({
                projectId: Number(value),
              })}
            />
            <DropdownField
              disabled={!!seed}
              label="Mức độ nghiêm trọng"
              options={severityOptions.map((value) => ({ value, label: slaSeverityLabel(value) }))}
              required
              value={mapping.severity}
              error={attemptedSubmit && !mapping.severity ? "Vui lòng chọn Mức độ nghiêm trọng." : undefined}
              onChange={(value) => updateMapping({
                severity: value as ISlaProjectSlaMapping["severity"],
                slaDefinitionId: 0,
              })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Quy tắc liên kết</h3>
            <p>Liên kết SLA đã phát hành và khoảng thời gian áp dụng.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              label="SLA đã phát hành"
              options={eligiblePolicies.map((policy) => ({
                value: String(policy.id),
                label: `${policy.code} · ${policy.version}`,
              }))}
              required
              searchable
              value={mapping.slaDefinitionId
                ? String(mapping.slaDefinitionId)
                : ""}
              error={attemptedSubmit && mapping.slaDefinitionId <= 0 ? "Vui lòng chọn SLA đã phát hành." : undefined}
              onChange={(value) => updateMapping({
                slaDefinitionId: Number(value),
              })}
            />
            <CustomTextField
              label="Mức độ ưu tiên dự án (1 là cao nhất)"
              required
              type="number"
              value={String(mapping.priority)}
              error={attemptedSubmit && (!Number.isInteger(mapping.priority) || mapping.priority <= 0) ? "Vui lòng nhập mức độ ưu tiên dự án lớn hơn 0." : undefined}
              onChange={(value) => updateMapping({ priority: Number(value) })}
            />
            <CustomTextField
              label="Hiệu lực từ"
              required
              type="date"
              value={mapping.effectiveFrom}
              error={attemptedSubmit && !mapping.effectiveFrom ? "Vui lòng chọn thời gian bắt đầu hiệu lực." : undefined}
              onChange={(value) => updateMapping({ effectiveFrom: value })}
            />
            <CustomTextField
              error={rangeError}
              label="Hiệu lực đến"
              type="date"
              value={mapping.effectiveTo || ""}
              onChange={(value) => updateMapping({
                effectiveTo: value || undefined,
              })}
            />
          </div>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default SlaMappingFlow;
