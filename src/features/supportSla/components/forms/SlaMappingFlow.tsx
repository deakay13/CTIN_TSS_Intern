import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { ISlaProjectOption } from "../../models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaSeverityLabel } from "../SlaUiLabels";
import styles from "./SlaForms.module.scss";

const TODAY = (): string => new Date().toISOString().slice(0, 10);

const emptyMapping = (): ISlaProjectSlaMapping => ({
  id: 0,
  projectId: 0,
  severity: "Medium",
  slaDefinitionId: 0,
  priority: 10,
  effectiveFrom: TODAY(),
  isDefault: false,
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

  const published = policies.filter((policy) =>
    policy.status === "Published" &&
    policy.effectiveFrom.slice(0, 10) <= TODAY() &&
    (!policy.effectiveTo || policy.effectiveTo.slice(0, 10) > TODAY()));
  const eligiblePolicies = published.filter((policy) =>
    policy.severity === mapping.severity);

  React.useEffect(() => {
    if (!open) return;
    setMapping(seed ? { ...seed } : emptyMapping());
    setIsDirty(false);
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
    mapping.priority > 0 &&
    !!mapping.effectiveFrom &&
    !rangeError;
  const canSubmit = hasScope && hasRule;

  const submit = async (): Promise<void> => {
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
      canContinue={canSubmit}
      currentStep={0}
      description="Liên kết dự án và mức độ nghiêm trọng với SLA đã phát hành theo độ ưu tiên và thời gian hiệu lực."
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
            <p>Liên kết SLA đã phát hành, độ ưu tiên và khoảng thời gian áp dụng.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              label="SLA đã phát hành"
              options={eligiblePolicies.map((policy) => ({
                value: String(policy.id),
                label: `${policy.code} · ${policy.version} · ${slaSeverityLabel(policy.severity)}`,
              }))}
              required
              searchable
              value={mapping.slaDefinitionId
                ? String(mapping.slaDefinitionId)
                : ""}
              onChange={(value) => updateMapping({
                slaDefinitionId: Number(value),
              })}
            />
            <CustomTextField
              label="Độ ưu tiên"
              required
              type="number"
              value={String(mapping.priority)}
              onChange={(value) => updateMapping({
                priority: Number(value),
              })}
            />
            <CustomTextField
              label="Hiệu lực từ"
              required
              type="date"
              value={mapping.effectiveFrom}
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
            <label className={styles.checkField}>
              <CustomCheckbox
                ariaLabel="Liên kết mặc định"
                checked={mapping.isDefault}
                onChange={(_, checked) => updateMapping({
                  isDefault: !!checked,
                })}
              />
              Liên kết mặc định
            </label>
          </div>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default SlaMappingFlow;
