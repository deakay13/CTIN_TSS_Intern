import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { ISlaProjectOption } from "../../models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import type { TicketSeverity } from "@features/supportCore";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import styles from "./SlaForms.module.scss";

const TODAY = (): string => new Date().toISOString().slice(0, 10);
// Severity values supported by the current TSS severity catalog.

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
  const [step, setStep] = React.useState(0);
  const [mapping, setMapping] = React.useState<ISlaProjectSlaMapping>(
    emptyMapping,
  );
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const published = policies.filter((policy) =>
    policy.status === "Published" &&
    policy.effectiveFrom.slice(0, 10) <= TODAY() &&
    (!policy.effectiveTo || policy.effectiveTo.slice(0, 10) > TODAY()));
  const selected = published.find((policy) =>
    policy.id === mapping.slaDefinitionId);
  const eligiblePolicies = published.filter((policy) =>
    policy.severity === mapping.severity);
  const selectedProject = projects.find((project) =>
    project.id === mapping.projectId);

  React.useEffect(() => {
    if (!open) return;
    setMapping(seed ? { ...seed } : emptyMapping());
    setStep(0);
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
  const canContinue = step === 0 ? hasScope : hasScope && hasRule;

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
      canContinue={canContinue}
      currentStep={step}
      description="Ánh xạ Project + Severity tới SLA Published theo priority và thời gian hiệu lực."
      flowId="SLA-FL-02"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={setStep}
      onSubmit={() => { void submit(); }}
      open={open}
      steps={[
        { id: "scope", label: "Phạm vi" },
        { id: "rule", label: "Rule" },
        { id: "review", label: "Xác nhận" },
      ]}
      submitLabel="Lưu mapping"
      title={seed ? "Chỉnh sửa Project Mapping" : "Tạo Project Mapping"}
    >
      {step === 0 && (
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
            label="Severity"
            options={severityOptions.map((value) => ({ value, label: value }))}
            required
            value={mapping.severity}
            onChange={(value) => updateMapping({
              severity: value as ISlaProjectSlaMapping["severity"],
              slaDefinitionId: 0,
            })}
          />
        </div>
      )}

      {step === 1 && (
        <div className={styles.formGrid}>
          <DropdownField
            label="SLA Published"
            options={eligiblePolicies.map((policy) => ({
              value: String(policy.id),
              label: `${policy.code} · ${policy.version} · ${policy.severity}`,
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
            label="Priority"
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
              ariaLabel="Mapping mặc định"
              checked={mapping.isDefault}
              onChange={(_, checked) => updateMapping({
                isDefault: !!checked,
              })}
            />
            Mapping mặc định
          </label>
        </div>
      )}

      {step === 2 && (
        <SlaReviewGrid items={[
          {
            label: "Project / Severity",
            value: `${selectedProject
              ? `${selectedProject.code} · ${selectedProject.name}`
              : mapping.projectId} / ${mapping.severity}`,
          },
          {
            label: "SLA snapshot",
            value: selected
              ? `${selected.code} · ${selected.version}`
              : "Chưa chọn",
          },
          { label: "Priority", value: mapping.priority },
          {
            label: "Khoảng hiệu lực",
            value: `${mapping.effectiveFrom} → ${mapping.effectiveTo || "Không giới hạn"}`,
          },
          {
            label: "Mặc định",
            value: mapping.isDefault ? "Có" : "Không",
          },
        ]} />
      )}
    </SlaFlowShell>
  );
};

export default SlaMappingFlow;
