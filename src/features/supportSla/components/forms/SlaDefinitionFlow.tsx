import * as React from "react";

import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { IBusinessCalendar } from "../../models/IBusinessCalendar";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
} from "../../models/ISlaPolicyAdministration";
import { SLA_POLICY_LIFECYCLE_STATUSES } from "../../models/ISlaPolicyAdministration";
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
import styles from "../../styles/SlaForms.module.scss";

const NOW = (): string => new Date().toISOString();
const STATUS_OPTIONS = SLA_POLICY_LIFECYCLE_STATUSES
  .map((value) => ({ value, label: slaCatalogStatusLabel(value) }));

const defaultDraft = (): ISlaPolicyDraftInput => ({
  code: "",
  name: "",
  severity: "Medium",
  calendarType: "BusinessHours",
  responseMinutes: 30,
  resolutionMinutes: daysToMinutes(1),
  effectiveFrom: NOW(),
  status: "Draft",
});

type ResolutionInputUnit = "minutes" | "hours" | "days";

interface IResolutionInput {
  unit: ResolutionInputUnit;
  label: string;
  value: string;
}

const formatInputNumber = (value: number): string =>
  String(Math.round(value * 100) / 100);

const resolutionInput = (minutes?: number): IResolutionInput => {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes < 0) {
    return { unit: "days", label: "ngày", value: "" };
  }
  const totalMinutes = Math.round(minutes);
  if (totalMinutes < 60) {
    return { unit: "minutes", label: "phút", value: formatInputNumber(totalMinutes) };
  }
  if (totalMinutes < 24 * 60) {
    return { unit: "hours", label: "giờ", value: formatInputNumber(totalMinutes / 60) };
  }
  return { unit: "days", label: "ngày", value: formatInputNumber(totalMinutes / (24 * 60)) };
};

const resolutionMinutesFromInput = (
  value: string,
  unit: ResolutionInputUnit,
): number | undefined => {
  if (!value.trim()) return undefined;
  const numeric = Number(value.replace(",", "."));
  if (!Number.isFinite(numeric)) return undefined;
  const minutes = unit === "minutes"
    ? numeric
    : unit === "hours"
      ? hoursToMinutes(numeric)
      : daysToMinutes(numeric);
  return typeof minutes === "number" && Number.isFinite(minutes)
    ? Math.round(minutes)
    : undefined;
};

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
  effectiveFrom: seed.effectiveFrom,
  effectiveTo: seed.effectiveTo,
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
  const [validationAttempted, setValidationAttempted] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDraft(toDraft(seed));
    setIsDirty(false);
    setValidationAttempted(false);
  }, [open, seed]);

  const selectedCalendar = React.useMemo(
    () => calendars.find((calendar) => calendar.id === draft.businessCalendarId),
    [calendars, draft.businessCalendarId],
  );
  const displayTimeZone = selectedCalendar?.timeZone || getSlaDisplayTimeZone();
  const displayTimeZoneLabel = selectedCalendar
    ? `múi giờ lịch: ${displayTimeZone}`
    : `múi giờ hiện tại: ${displayTimeZone}`;
  const resolutionField = resolutionInput(draft.resolutionMinutes);
  const severityDropdownOptions = React.useMemo(
    () => severityOptions
      .map((value) => value.trim())
      .filter((value, index, values) => Boolean(value) && values.indexOf(value) === index)
      .map((value) => ({ value, label: slaSeverityLabel(value) })),
    [severityOptions],
  );

  const updateDraft = (patch: Partial<ISlaPolicyDraftInput>): void => {
    setDraft((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const effectiveError = draft.effectiveTo &&
    draft.effectiveTo <= draft.effectiveFrom
    ? "Thời gian kết thúc hiệu lực phải sau thời gian bắt đầu."
    : undefined;
  const normalizedCode = draft.code.trim();
  const validationErrors = {
    code: !normalizedCode ? "Vui lòng nhập Mã SLA." : undefined,
    effectiveFrom: !draft.effectiveFrom ? "Vui lòng chọn thời gian bắt đầu hiệu lực." : undefined,
    effectiveTo: effectiveError,
    severity: !draft.severity ? "Vui lòng chọn mức độ sự cố." : undefined,
    responseMinutes: draft.responseMinutes <= 0 ? "Vui lòng nhập thời gian phản hồi lớn hơn 0." : undefined,
    resolutionMinutes: (draft.resolutionMinutes || 0) <= 0 ? "Vui lòng nhập thời gian xử lý lớn hơn 0." : undefined,
    calendar: !draft.businessCalendarId ? "Vui lòng chọn Lịch chính sách." : undefined,
    status: !draft.status ? "Vui lòng chọn Trạng thái." : undefined,
  };
  const hasValidationErrors = Object.values(validationErrors).some(Boolean);

  const submit = async (): Promise<void> => {
    setValidationAttempted(true);
    if (hasValidationErrors) return;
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
      canContinue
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
              label="Mã SLA"
              required
              error={validationAttempted ? validationErrors.code : undefined}
              value={draft.code}
              onChange={(value) => updateDraft({
                code: value.trimStart(),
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
              label="Mức độ sự cố"
              options={severityDropdownOptions}
              placeholder="Chọn mức độ sự cố"
              required
              error={validationAttempted ? validationErrors.severity : undefined}
              searchable
              value={draft.severity || ""}
              onChange={(value) => updateDraft({ severity: value || undefined })}
            />
            <CustomTextField
              label={`Bắt đầu hiệu lực (${displayTimeZoneLabel})`}
              required
              error={validationAttempted ? validationErrors.effectiveFrom : undefined}
              type="datetime-local"
              value={toDateTimeLocalInput(draft.effectiveFrom, displayTimeZone)}
              onChange={(value) => updateDraft({
                effectiveFrom: fromDateTimeLocalInput(value, displayTimeZone),
              })}
            />
            <CustomTextField
              error={validationAttempted ? validationErrors.effectiveTo : undefined}
              label={`Kết thúc hiệu lực (${displayTimeZoneLabel})`}
              type="datetime-local"
              value={toDateTimeLocalInput(draft.effectiveTo, displayTimeZone)}
              onChange={(value) => updateDraft({
                effectiveTo: value ? fromDateTimeLocalInput(value, displayTimeZone) : undefined,
              })}
            />
            <DropdownField
              label="Trạng thái"
              options={STATUS_OPTIONS}
              required
              error={validationAttempted ? validationErrors.status : undefined}
              value={draft.status || "Draft"}
              onChange={(value) => updateDraft({
                status: value as ISlaPolicyDraftInput["status"],
              })}
            />
            <DropdownField
              label="Lịch chính sách"
              options={calendarOptions}
              required
              error={validationAttempted ? validationErrors.calendar : undefined}
              searchable
              value={draft.businessCalendarId ? String(draft.businessCalendarId) : ""}
              onChange={(value) => updateDraft({
                calendarType: "BusinessHours",
                businessCalendarId: Number(value) || undefined,
              })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Mục tiêu thời gian</h3>
            <p>Nhập đúng đơn vị nghiệp vụ: phản hồi theo phút, xử lý trực tiếp và xử lý tạm thời theo giờ; xử lý triệt để sẽ hiển thị theo phút, giờ hoặc ngày tùy thời lượng.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              label="Phản hồi đầu tiên (phút)"
              required
              type="number"
              error={validationAttempted ? validationErrors.responseMinutes : undefined}
              value={String(draft.responseMinutes)}
              onChange={(value) => updateDraft({ responseMinutes: Number(value) })}
            />
            <CustomTextField
              label={`Xử lý triệt để (${resolutionField.label})`}
              required
              type="number"
              error={validationAttempted ? validationErrors.resolutionMinutes : undefined}
              value={resolutionField.value}
              onChange={(value) => updateDraft({
                resolutionMinutes: resolutionMinutesFromInput(value, resolutionField.unit),
              })}
            />
            <CustomTextField
              label="Xử lý trực tiếp (giờ)"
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
      </div>
    </SlaFlowShell>
  );  
};

export default SlaDefinitionFlow
