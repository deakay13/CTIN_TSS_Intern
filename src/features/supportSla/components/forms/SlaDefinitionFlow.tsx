import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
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
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaCatalogStatusLabel, slaSeverityLabel } from "../SlaUiLabels";
import { SlaDurationField } from "./SlaDurationField";
import styles from "./SlaForms.module.scss";

const NOW = (): string => new Date().toISOString();
const DISPLAY_TIME_ZONE = getSlaDisplayTimeZone();
const STATUS_OPTIONS = SLA_POLICY_LIFECYCLE_STATUSES
  .map((value) => ({ value, label: slaCatalogStatusLabel(value) }));

type DurationFieldKey = "response" | "onsite" | "workaround" | "resolution" | "update";

const validDurationFields = (): Record<DurationFieldKey, boolean> => ({
  response: true,
  onsite: true,
  workaround: true,
  resolution: true,
  update: true,
});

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
  const [durationValidity, setDurationValidity] =
    React.useState<Record<DurationFieldKey, boolean>>(validDurationFields);

  React.useEffect(() => {
    if (!open) return;
    setDraft(toDraft(seed));
    setIsDirty(false);
    setDurationValidity(validDurationFields());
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
    !/^SLA-[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(draft.code.trim())
    ? "Mã SLA phải theo định dạng SLA-x (ví dụ: SLA-GOLD, SLA-24H)."
    : undefined;
  const canSubmit = !!draft.code.trim() &&
    !!draft.severity &&
    !!draft.effectiveFrom &&
    !effectiveError &&
    !codeError &&
    draft.priority > 0 &&
    draft.responseMinutes > 0 &&
    (draft.resolutionMinutes || 0) > 0 &&
    Object.keys(durationValidity).every((key) =>
      durationValidity[key as DurationFieldKey]) &&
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
            <CustomTextField
              label="Độ ưu tiên"
              required
              type="number"
              value={String(draft.priority)}
              onChange={(value) => updateDraft({ priority: Number(value) })}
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
            <label className={styles.checkField}>
              <CustomCheckbox
                ariaLabel="Dùng làm SLA mặc định"
                checked={draft.isDefault}
                onChange={(_, checked) => updateDraft({ isDefault: !!checked })}
              />
              Dùng làm SLA mặc định
            </label>
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Mục tiêu thời gian</h3>
            <p>Nhập thời lượng theo giờ và phút; hệ thống tự quy đổi sang tổng phút làm việc.</p>
          </div>
          <div className={styles.formGrid}>
            <SlaDurationField
              key={`response-${open}-${seed?.id || "new"}`}
              label="Phản hồi đầu tiên"
              required
              value={draft.responseMinutes}
              onChange={(value) => updateDraft({ responseMinutes: value || 0 })}
              onValidationChange={(isValid) => setDurationValidity((current) => ({ ...current, response: isValid }))}
            />
            <SlaDurationField
              key={`resolution-${open}-${seed?.id || "new"}`}
              label="Xử lý hoàn tất"
              required
              value={draft.resolutionMinutes}
              onChange={(value) => updateDraft({ resolutionMinutes: value })}
              onValidationChange={(isValid) => setDurationValidity((current) => ({ ...current, resolution: isValid }))}
            />
            <SlaDurationField
              key={`onsite-${open}-${seed?.id || "new"}`}
              label="Có mặt tại hiện trường"
              value={draft.onsiteMinutes}
              onChange={(value) => updateDraft({ onsiteMinutes: value })}
              onValidationChange={(isValid) => setDurationValidity((current) => ({ ...current, onsite: isValid }))}
            />
            <SlaDurationField
              key={`workaround-${open}-${seed?.id || "new"}`}
              label="Khắc phục tạm thời"
              value={draft.workaroundMinutes}
              onChange={(value) => updateDraft({ workaroundMinutes: value })}
              onValidationChange={(isValid) => setDurationValidity((current) => ({ ...current, workaround: isValid }))}
            />
            <SlaDurationField
              key={`update-${open}-${seed?.id || "new"}`}
              label="Chu kỳ cập nhật"
              value={draft.updateMinutes}
              onChange={(value) => updateDraft({ updateMinutes: value })}
              onValidationChange={(isValid) => setDurationValidity((current) => ({ ...current, update: isValid }))}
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
