import * as React from "react";

import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { IBusinessCalendar } from "../../models/IBusinessCalendar";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
} from "../../models/ISlaPolicyAdministration";
import { SLA_POLICY_LIFECYCLE_STATUSES } from "../../models/ISlaPolicyAdministration";
import type { TicketSeverity } from "@features/supportCore";
import {
  fromDateTimeLocalInput,
  getSlaDisplayTimeZone,
  toDateTimeLocalInput,
} from "../../services/SlaEffectivePeriodPolicy";
import {
  daysToMinutes,
  hoursToMinutes,
  minutesToDays,
  minutesToHours,
} from "../../services/SlaDurationUnitPolicy";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaCatalogStatusLabel, slaSeverityLabel } from "../SlaUiLabels";
import styles from "./SlaForms.module.scss";

const NOW = (): string => new Date().toISOString();
const DISPLAY_TIME_ZONE = getSlaDisplayTimeZone();
const STATUS_OPTIONS = SLA_POLICY_LIFECYCLE_STATUSES
  .map((value) => ({ value, label: slaCatalogStatusLabel(value) }));

const defaultDraft = (): ISlaPolicyDraftInput => ({
  code: "",
  name: "",
  severity: "Medium",
  calendarType: "BusinessHours",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: NOW(),
  priority: 10,
  isDefault: false,
  status: "Draft",
});

const toDraft = (
  seed?: ISlaPolicyAdministrationRecord,
): ISlaPolicyDraftInput => seed ? {
  code: seed.code,
  name: seed.name,
  description: seed.description,
  severity: seed.severity,
  calendarType: seed.calendarType,
  businessCalendarId: seed.businessCalendarId,
  responseMinutes: seed.responseMinutes,
  onsiteMinutes: seed.onsiteMinutes,
  workaroundMinutes: seed.workaroundMinutes,
  resolutionMinutes: seed.resolutionMinutes,
  updateMinutes: seed.updateMinutes,
  effectiveFrom: seed.effectiveFrom,
  effectiveTo: seed.effectiveTo,
  priority: seed.priority,
  isDefault: seed.isDefault,
  status: seed.status,
} : defaultDraft();

export const SlaDefinitionFlow: React.FC<{
  open: boolean;
  seed?: ISlaPolicyAdministrationRecord;
  calendars: readonly IBusinessCalendar[];
  severityOptions: readonly string[];
  onCancel: () => void;
  onPublish: (command: ISlaPublishCommand) => Promise<boolean>;
}> = ({ open, seed, calendars, severityOptions, onCancel, onPublish }) => {
  const [draft, setDraft] = React.useState<ISlaPolicyDraftInput>(defaultDraft);
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDraft(toDraft(seed));
    setIsDirty(false);
  }, [open, seed]);

  const updateDraft = (patch: Partial<ISlaPolicyDraftInput>): void => {
    setDraft((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const effectiveError = draft.effectiveTo &&
    draft.effectiveTo <= draft.effectiveFrom
    ? "Thời gian kết thúc hiệu lực phải sau thời gian bắt đầu."
    : undefined;
  const codeError = draft.code.trim() &&
    !/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/i.test(draft.code.trim())
    ? "Mã SLA chỉ được chứa chữ, số, dấu gạch ngang hoặc gạch dưới."
    : undefined;
  const canSubmit = !!draft.code.trim() &&
    !!draft.severity &&
    !!draft.effectiveFrom &&
    !effectiveError &&
    !codeError &&
    draft.responseMinutes > 0 &&
    (draft.resolutionMinutes || 0) > 0 &&
    (draft.onsiteMinutes === undefined || draft.onsiteMinutes > 0) &&
    (draft.workaroundMinutes === undefined || draft.workaroundMinutes > 0) &&
    !!draft.businessCalendarId &&
    !!draft.status;
  const normalizedCode = draft.code.trim().toUpperCase();

  const submit = async (): Promise<void> => {
    setIsSubmitting(true);
    try {
      const command: ISlaPublishCommand = seed
        ? seed.status === "Draft"
          ? {
            intent: "UpdateDraft",
            sourcePolicyId: seed.id,
            draft: { ...draft, code: normalizedCode, name: normalizedCode },
          }
          : {
            intent: "CreateNewVersion",
            sourcePolicyId: seed.id,
            draft: { ...draft, code: normalizedCode, name: normalizedCode },
          }
        : {
          intent: "CreateNewCode",
          draft: { ...draft, code: normalizedCode, name: normalizedCode },
        };
      if (await onPublish(command)) {
        setIsDirty(false);
        onCancel();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const calendarOptions = calendars
    .filter((calendar) =>
      (calendar.status ? calendar.status === "Published" : calendar.isActive) &&
      calendar.workingPeriods.length > 0)
    .map((calendar) => ({
      value: String(calendar.id),
      label: `${calendar.code} · ${calendar.name} · ${calendar.timeZone}`,
    }));

  return (
    <SlaFlowShell
      canContinue={canSubmit}
      currentStep={0}
      description={seed
        ? "Cập nhật toàn bộ thông tin trên cùng một trang; SharePoint giữ lịch sử phiên bản."
        : "Khai báo đầy đủ chính sách, mục tiêu thời gian và lịch áp dụng trước khi tạo SLA."}
      flowId="SLA-FL-01"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={() => undefined}
      onSubmit={() => { void submit(); }}
      open={open}
      singlePage
      steps={[]}
      submitLabel={seed
        ? seed.status === "Draft" ? "Cập nhật bản nháp" : "Tạo phiên bản"
        : draft.status === "Published" ? "Tạo và phát hành" : "Tạo SLA"}
      title={seed ? `Cập nhật SLA ${seed.code}` : "Tạo chính sách SLA"}
    >
      <div className={styles.formSections}>
        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Thông tin SLA</h3>
            <p>Mã, mức độ, thời gian hiệu lực và trạng thái áp dụng.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              disabled={!!seed}
              error={codeError}
              label="Mã SLA"
              required
              value={draft.code}
              onChange={(value) => updateDraft({
                code: value.trimStart().toUpperCase(),
              })}
            />
            <CustomTextField
              label="Mô tả"
              multiline
              rows={3}
              value={draft.description || ""}
              onChange={(value) => updateDraft({ description: value || undefined })}
            />
            <DropdownField
              label="Mức độ nghiêm trọng"
              options={severityOptions.map((value) => ({ value, label: slaSeverityLabel(value) }))}
              required
              value={draft.severity}
              onChange={(value) => updateDraft({
                severity: value as TicketSeverity,
              })}
            />
            <CustomTextField
              label={`Bắt đầu hiệu lực (giờ địa phương: ${DISPLAY_TIME_ZONE})`}
              required
              type="datetime-local"
              value={toDateTimeLocalInput(draft.effectiveFrom)}
              onChange={(value) => updateDraft({
                effectiveFrom: fromDateTimeLocalInput(value),
              })}
            />
            <CustomTextField
              error={effectiveError}
              label={`Kết thúc hiệu lực (giờ địa phương: ${DISPLAY_TIME_ZONE})`}
              type="datetime-local"
              value={toDateTimeLocalInput(draft.effectiveTo)}
              onChange={(value) => updateDraft({
                effectiveTo: value ? fromDateTimeLocalInput(value) : undefined,
              })}
            />
            <DropdownField
              label="Trạng thái"
              options={STATUS_OPTIONS}
              required
              value={draft.status || "Draft"}
              onChange={(value) => updateDraft({
                status: value as ISlaPolicyDraftInput["status"],
              })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Mục tiêu thời gian</h3>
            <p>Nhập đúng đơn vị nghiệp vụ: phản hồi theo phút, onsite và xử lý tạm thời theo giờ, xử lý triệt để theo ngày.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              label="Phản hồi đầu tiên (phút)"
              required
              type="number"
              value={String(draft.responseMinutes)}
              onChange={(value) => updateDraft({ responseMinutes: Number(value) })}
            />
            <CustomTextField
              label="Xử lý triệt để (ngày)"
              required
              type="number"
              value={String(minutesToDays(draft.resolutionMinutes) || "")}
              onChange={(value) => updateDraft({ resolutionMinutes: daysToMinutes(value ? Number(value) : undefined) })}
            />
            <CustomTextField
              label="Onsite (giờ)"
              type="number"
              value={String(minutesToHours(draft.onsiteMinutes) || "")}
              onChange={(value) => updateDraft({ onsiteMinutes: hoursToMinutes(value ? Number(value) : undefined) })}
            />
            <CustomTextField
              label="Xử lý tạm thời (giờ)"
              type="number"
              value={String(minutesToHours(draft.workaroundMinutes) || "")}
              onChange={(value) => updateDraft({ workaroundMinutes: hoursToMinutes(value ? Number(value) : undefined) })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Lịch áp dụng</h3>
            <p>Chọn lịch tính SLA đã phát hành và có khung giờ tính SLA.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              label="Lịch tính SLA"
              options={calendarOptions}
              required
              searchable
              value={draft.businessCalendarId ? String(draft.businessCalendarId) : ""}
              onChange={(value) => updateDraft({
                calendarType: "BusinessHours",
                businessCalendarId: Number(value) || undefined,
              })}
            />
          </div>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default SlaDefinitionFlow;
