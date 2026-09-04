import * as React from "react";

import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { ISlaProjectOption } from "../../models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import {
  getProjectSlaEffectiveEndDate,
  getProjectSlaEffectivePeriodIssue,
  PROJECT_OPEN_ENDED_DATE_KEY,
} from "../../policies/ProjectSlaMappingEffectivePeriodPolicy";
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
  onCancel: () => void;
  onSave: (mapping: ISlaProjectSlaMapping) => Promise<boolean>;
}> = ({ open, seed, policies, projects, onCancel, onSave }) => {
  const [mapping, setMapping] = React.useState<ISlaProjectSlaMapping>(
    emptyMapping,
  );
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);

  const published = policies.filter((policy) =>
    policy.status === "Published" &&
    !!policy.severity &&
    policy.effectiveFrom.slice(0, 10) <= TODAY() &&
    (!policy.effectiveTo || policy.effectiveTo.slice(0, 10) > TODAY()));
  const selectedPolicy = policies.find((policy) =>
    policy.id === mapping.slaDefinitionId);
  const selectedProject = projects.find((project) =>
    project.id === mapping.projectId);
  const effectiveTo = getProjectSlaEffectiveEndDate(mapping, selectedProject);
  const effectivePeriodError = getProjectSlaEffectivePeriodIssue(
    mapping,
    selectedProject,
  );
  const projectOptions = projects
    .filter((project) =>
      !project.serviceEndDate ||
      project.serviceEndDate >= TODAY() ||
      project.id === seed?.projectId)
    .map((project) => ({
      value: String(project.id),
      label: `${project.code} · ${project.name}`,
    }));
  React.useEffect(() => {
    if (!open) return;
    setMapping(seed
      ? {
        ...seed,
        effectiveTo: seed.effectiveTo === PROJECT_OPEN_ENDED_DATE_KEY
          ? undefined
          : seed.effectiveTo,
      }
      : emptyMapping());
    setIsDirty(false);
    setAttemptedSubmit(false);
  }, [open, seed]);

  const updateMapping = (
    patch: Partial<ISlaProjectSlaMapping>,
  ): void => {
    setMapping((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const selectPolicy = (value: string): void => {
    const policy = published.find((item) => item.id === Number(value));
    if (!policy?.severity) return;
    updateMapping({
      slaDefinitionId: policy.id,
      severity: policy.severity as ISlaProjectSlaMapping["severity"],
      severityId: policy.severityId,
    });
  };

  const selectProject = (value: string): void => {
    updateMapping({ projectId: Number(value) });
  };

  const rangeError = mapping.effectiveTo &&
    mapping.effectiveTo <= mapping.effectiveFrom
    ? "Ngày kết thúc phải sau ngày bắt đầu."
    : undefined;
  const hasScope = mapping.projectId > 0 && !!mapping.severity;
  const hasRule = mapping.slaDefinitionId > 0 &&
    Number.isInteger(mapping.priority) && mapping.priority > 0 &&
    !!mapping.effectiveFrom &&
    !rangeError &&
    !effectivePeriodError;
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
            <p>Chọn dự án và SLA; mức độ nghiêm trọng sẽ tự động lấy theo SLA.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              disabled={!!seed}
              label="Dự án"
              options={projectOptions}
              required
              searchable
              value={mapping.projectId ? String(mapping.projectId) : ""}
              error={attemptedSubmit && mapping.projectId <= 0 ? "Vui lòng chọn Dự án." : undefined}
              onChange={selectProject}
            />
            <DropdownField
              label="SLA đã phát hành"
              options={published.map((policy) => ({
                value: String(policy.id),
                label: `${policy.code} · ${policy.version} · ${slaSeverityLabel(policy.severity!)}`,
              }))}
              required
              searchable
              value={mapping.slaDefinitionId
                ? String(mapping.slaDefinitionId)
                : ""}
              error={attemptedSubmit && mapping.slaDefinitionId <= 0 ? "Vui lòng chọn SLA đã phát hành." : undefined}
              onChange={selectPolicy}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Quy tắc liên kết</h3>
            <p>Mức độ lấy theo SLA; để trống ngày kết thúc riêng thì liên kết không có giới hạn riêng.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              label="Mức độ nghiêm trọng"
              placeholder="Tự động theo SLA đã chọn"
              readOnly
              value={selectedPolicy?.severity
                ? slaSeverityLabel(selectedPolicy.severity)
                : ""}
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
              label="Hiệu lực từ (tự động)"
              readOnly
              required
              type="date"
              value={mapping.effectiveFrom}
              error={attemptedSubmit && !mapping.effectiveFrom
                ? "Vui lòng chọn thời gian bắt đầu hiệu lực."
                : undefined}
            />
            <CustomTextField
              error={rangeError}
              label="Hiệu lực đến riêng của liên kết"
              placeholder="Để trống = không giới hạn riêng"
              type="date"
              value={mapping.effectiveTo || ""}
              onChange={(value) => updateMapping({
                effectiveTo: value || undefined,
              })}
            />
            <CustomTextField
              error={effectivePeriodError}
              label="Hiệu lực thực tế đến"
              placeholder={selectedProject ? "Không giới hạn" : "Chọn dự án để xem"}
              readOnly
              value={effectiveTo || ""}
            />
          </div>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default SlaMappingFlow;
