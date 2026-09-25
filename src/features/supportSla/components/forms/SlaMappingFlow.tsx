import * as React from "react";

import { MultiSelectDropdown } from "@core/ui";
import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { ISlaProjectOption } from "../../models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import {
  getProjectSlaEffectiveEndDate,
  getProjectSlaEffectivePeriodIssue,
  isProjectSlaProjectExpired,
  PROJECT_OPEN_ENDED_DATE_KEY,
} from "../../policies/ProjectSlaMappingEffectivePeriodPolicy";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaSeverityLabel } from "../SlaUiLabels";
import styles from "../../styles/SlaForms.module.scss";

const TODAY = (): string => new Date().toISOString().slice(0, 10);

const customerKey = (project: ISlaProjectOption): string => {
  if (project.customerId && project.customerId > 0) return `id:${project.customerId}`;
  const code = project.customerCode?.trim().toLowerCase();
  return code ? `code:${code}` : "";
};

const customerLabel = (project: ISlaProjectOption): string => {
  const code = project.customerCode?.trim();
  const name = project.customerName?.trim();
  if (code && name && code !== name) return `${code} · ${name}`;
  return name || code || (project.customerId ? `Khách hàng #${project.customerId}` : "");
};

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
  onSave: (mappings: readonly ISlaProjectSlaMapping[]) => Promise<boolean>;
}> = ({ open, seed, policies, projects, onCancel, onSave }) => {
  const [mapping, setMapping] = React.useState<ISlaProjectSlaMapping>(
    emptyMapping,
  );
  const [selectedCustomerKey, setSelectedCustomerKey] = React.useState("");
  const [selectedProjectIds, setSelectedProjectIds] = React.useState<string[]>([]);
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
  const selectedProjects = selectedProjectIds
    .map((projectId) => projects.find((project) => project.id === Number(projectId)))
    .filter((project): project is ISlaProjectOption => Boolean(project));
  const selectedProject = selectedProjects.length === 1 ? selectedProjects[0] : undefined;
  const effectiveTo = selectedProject
    ? getProjectSlaEffectiveEndDate(mapping, selectedProject)
    : undefined;
  const effectivePeriodError = selectedProjects
    .map((project) => getProjectSlaEffectivePeriodIssue(mapping, project))
    .find((issue, index) => Boolean(issue) && !isProjectSlaProjectExpired(selectedProjects[index]));
  const customerOptions = React.useMemo(() => {
    const options = new Map<string, { value: string; label: string }>();
    projects.forEach((project) => {
      const value = customerKey(project);
      const label = customerLabel(project);
      if (value && label && !options.has(value)) options.set(value, { value, label });
    });
    return Array.from(options.values()).sort((left, right) =>
      left.label.localeCompare(right.label, "vi"));
  }, [projects]);
  const projectOptions = projects
    .filter((project) => {
      const belongsToCustomer = selectedCustomerKey
        ? customerKey(project) === selectedCustomerKey
        : !!seed && project.id === seed.projectId;
      return belongsToCustomer;
    })
    .map((project) => ({
      value: String(project.id),
      label: `${project.code} · ${project.name}`,
    }));
  React.useEffect(() => {
    if (!open) return;
    const seedProject = seed && projects.find((project) => project.id === seed.projectId);
    setMapping(seed
      ? {
        ...seed,
        effectiveTo: seed.effectiveTo === PROJECT_OPEN_ENDED_DATE_KEY
          ? undefined
          : seed.effectiveTo,
      }
      : emptyMapping());
    setSelectedCustomerKey(seedProject ? customerKey(seedProject) : "");
    setSelectedProjectIds(seed ? [String(seed.projectId)] : []);
    setIsDirty(false);
    setAttemptedSubmit(false);
  }, [open, projects, seed]);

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

  const selectCustomer = (value: string): void => {
    setSelectedCustomerKey(value);
    setSelectedProjectIds([]);
    updateMapping({ projectId: 0 });
  };

  const selectProjects = (value: string | string[] | null): void => {
    const values = Array.isArray(value) ? value : value ? [value] : [];
    const projectIds = values.filter((projectId) => projectOptions.some((option) => option.value === projectId));
    setSelectedProjectIds(projectIds);
    updateMapping({ projectId: Number(projectIds[0] || 0) });
  };

  const rangeError = mapping.effectiveTo &&
    mapping.effectiveTo <= mapping.effectiveFrom
    ? "Ngày kết thúc phải sau ngày bắt đầu."
    : undefined;
  const hasScope = selectedProjectIds.length > 0 && !!mapping.severity;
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
      const mappings = selectedProjectIds.map((projectId) => ({
        ...mapping,
        projectId: Number(projectId),
      }));
      if (await onSave(mappings)) {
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
            <p>Chọn khách hàng, một hoặc nhiều dự án và SLA; mức độ sự cố sẽ tự động lấy theo SLA.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              disabled={!!seed}
              error={attemptedSubmit && !selectedCustomerKey ? "Vui lòng chọn Khách hàng." : undefined}
              label="Khách hàng"
              options={customerOptions}
              required
              searchable
              value={selectedCustomerKey}
              onChange={selectCustomer}
            />
            <div
              className={styles.compactProjectPicker}
              style={{
                "--selected-project-count": `"${selectedProjectIds.length}"`,
              } as React.CSSProperties}
            >
              <MultiSelectDropdown
                disabled={!!seed || !selectedCustomerKey}
                error={attemptedSubmit && !selectedProjectIds.length ? "Vui lòng chọn ít nhất một Dự án." : undefined}
                label="Dự án"
                multiple
                noOptionsText={selectedCustomerKey
                  ? "Khách hàng này chưa có dự án phù hợp."
                  : "Chọn khách hàng trước."}
                options={projectOptions}
                placeholder={selectedCustomerKey ? "Chọn một hoặc nhiều dự án" : "Chọn khách hàng trước"}
                required
                showSelectAll
                selectAllText="Chọn tất cả dự án"
                value={selectedProjectIds}
                onChange={selectProjects}
              />
              {selectedProjectIds.length > 0 && (
                <span className={styles.projectSelectionSummary} aria-live="polite">
                  Đã chọn {selectedProjectIds.length} dự án
                </span>
              )}
            </div>
            <DropdownField
              label="SLA đã phát hành"
              options={published.map((policy) => ({
                value: String(policy.id),
                label: `${policy.name} - ${slaSeverityLabel(policy.severity!)}`,
              }))}
              required
              searchable
              value={mapping.slaDefinitionId
                ? String(mapping.slaDefinitionId)
                : ""}
              error={attemptedSubmit && mapping.slaDefinitionId <= 0 ? "Vui lòng chọn SLA đã phát hành." : undefined}
              onChange={selectPolicy}
            />
            <CustomTextField
              label="Mức độ sự cố"
              placeholder="Tự động theo SLA đã chọn"
              readOnly
              value={selectedPolicy?.severity
                ? slaSeverityLabel(selectedPolicy.severity)
                : ""}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Quy tắc liên kết</h3>
            <p>Thiết lập mức độ ưu tiên và thời gian hiệu lực; để trống ngày kết thúc riêng thì liên kết không có giới hạn riêng.</p>
          </div>
          <div className={styles.formGrid}>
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
              placeholder={selectedProjectIds.length > 1
                ? "Tính theo từng dự án"
                : selectedProject ? "Không giới hạn" : "Chọn dự án để xem"}
              readOnly
              value={selectedProjectIds.length > 1 ? "Tính theo từng dự án" : effectiveTo || ""}
            />
          </div>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default SlaMappingFlow;
