import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";

import type { IBusinessCalendar } from "../../models/IBusinessCalendar";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
} from "../../models/ISlaPolicyAdministration";
import type { TicketSeverity } from "@features/supportCore";
import { SLA_POLICY_LIFECYCLE_STATUSES } from "../../models/ISlaPolicyAdministration";
import {
  formatSlaInstant,
  fromDateTimeLocalInput,
  getSlaDisplayTimeZone,
  toDateTimeLocalInput,
} from "../../services/SlaEffectivePeriodPolicy";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import styles from "./SlaForms.module.scss";

const NOW = (): string => new Date().toISOString();
const DISPLAY_TIME_ZONE = getSlaDisplayTimeZone();
const STATUS_OPTIONS = SLA_POLICY_LIFECYCLE_STATUSES
  .map((value) => ({ value, label: value }));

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
  const [step, setStep] = React.useState(0);
  const [draft, setDraft] = React.useState<ISlaPolicyDraftInput>(defaultDraft);
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDraft(toDraft(seed));
    setStep(0);
    setIsDirty(false);
  }, [open, seed]);

  const updateDraft = (
    patch: Partial<ISlaPolicyDraftInput>,
  ): void => {
    setDraft((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const effectiveError = draft.effectiveTo &&
    draft.effectiveTo <= draft.effectiveFrom
    ? "Thời gian kết thúc hiệu lực phải sau thời gian bắt đầu."
    : undefined;
  const codeError = draft.code.trim() && !/^SLA-[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(draft.code.trim())
    ? "Mã SLA phải theo định dạng SLA-x (ví dụ: SLA-GOLD, SLA-24H)."
    : undefined;
  const canContinue = step === 0
    ? !!draft.code.trim() && !!draft.effectiveFrom &&
      !effectiveError && !codeError
    : step === 1
      ? draft.responseMinutes > 0 &&
        (draft.resolutionMinutes || 0) > 0
      : step === 2
      ? !!draft.businessCalendarId
        : true;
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

  return (
    <SlaFlowShell
      canContinue={canContinue}
      currentStep={step}
      description={seed
        ? "Lưu trên cùng item SLA; SharePoint tự tạo VersionLabel và giữ lịch sử thay đổi."
        : "Khai báo policy theo thời gian cụ thể; SharePoint quản lý lịch sử phiên bản sau khi tạo."}
      flowId="SLA-FL-01"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={setStep}
      onSubmit={() => { void submit(); }}
      open={open}
      steps={[
        { id: "identity", label: "Thông tin" },
        { id: "targets", label: "Cam kết" },
        { id: "calendar", label: "Lịch & cảnh báo" },
        { id: "review", label: "Kiểm tra" },
      ]}
      submitLabel={draft.status === "Draft" ? "Lưu Draft" : seed ? "Lưu cập nhật" : "Publish SLA"}
      title={seed ? `Cập nhật SLA ${seed.code}` : "Tạo SLA Definition"}
    >
      {step === 0 && (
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
            label="Severity"
            options={severityOptions.map((value) => ({ value, label: value }))}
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
              effectiveTo: value
                ? fromDateTimeLocalInput(value)
                : undefined,
            })}
          />
          <CustomTextField
            label="Priority"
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
              onChange={(_, checked) => updateDraft({
                isDefault: !!checked,
              })}
            />
            Dùng làm SLA mặc định
          </label>
        </div>
      )}

      {step === 1 && (
        <div className={styles.formGrid}>
          <CustomTextField label="Phản hồi đầu tiên (phút)" required type="number" value={String(draft.responseMinutes)} onChange={(value) => updateDraft({ responseMinutes: Number(value) })} />
          <CustomTextField label="Xử lý hoàn tất (phút)" required type="number" value={String(draft.resolutionMinutes || "")} onChange={(value) => updateDraft({ resolutionMinutes: Number(value) })} />
          <CustomTextField label="Làm trực tiếp (phút)" type="number" value={String(draft.onsiteMinutes || "")} onChange={(value) => updateDraft({ onsiteMinutes: Number(value) || undefined })} />
          <CustomTextField label="Khắc phục tạm thời (phút)" type="number" value={String(draft.workaroundMinutes || "")} onChange={(value) => updateDraft({ workaroundMinutes: Number(value) || undefined })} />
          <CustomTextField label="Chu kỳ cập nhật (phút)" type="number" value={String(draft.updateMinutes || "")} onChange={(value) => updateDraft({ updateMinutes: Number(value) || undefined })} />
        </div>
      )}

      {step === 2 && (
        <div className={styles.formGrid}>
          <DropdownField
            label="Business calendar"
            options={calendars
              .filter((calendar) => calendar.isActive)
              .map((calendar) => ({
                value: String(calendar.id),
                label: `${calendar.code} · ${calendar.timeZone}`,
              }))}
            required
            searchable
            value={draft.businessCalendarId
              ? String(draft.businessCalendarId)
              : ""}
            onChange={(value) => updateDraft({
              calendarType: "BusinessHours",
              businessCalendarId: Number(value) || undefined,
            })}
          />
        </div>
      )}

      {step === 3 && (
        <SlaReviewGrid items={[
          { label: "Mã SLA", value: normalizedCode },
          { label: "Severity", value: draft.severity },
          {
            label: `Bắt đầu hiệu lực (${DISPLAY_TIME_ZONE})`,
            value: formatSlaInstant(draft.effectiveFrom),
          },
          {
            label: `Kết thúc hiệu lực (${DISPLAY_TIME_ZONE})`,
            value: formatSlaInstant(draft.effectiveTo),
          },
          { label: "Priority", value: String(draft.priority) },
          { label: "Trạng thái", value: draft.status || "Draft" },
          {
            label: "SLA mặc định",
            value: draft.isDefault ? "Có" : "Không",
          },
          {
            label: "Phản hồi đầu tiên",
            value: `${draft.responseMinutes} phút`,
          },
          {
            label: "Xử lý hoàn tất",
            value: `${draft.resolutionMinutes} phút`,
          },
          {
            label: "Làm trực tiếp",
            value: draft.onsiteMinutes
              ? `${draft.onsiteMinutes} phút`
              : "Không áp dụng",
          },
          {
            label: "Khắc phục tạm thời",
            value: draft.workaroundMinutes
              ? `${draft.workaroundMinutes} phút`
              : "Không áp dụng",
          },
          {
            label: "Chu kỳ cập nhật",
            value: draft.updateMinutes
              ? `${draft.updateMinutes} phút`
              : "Không áp dụng",
          },
          {
            label: "Business calendar",
            value: (() => {
              const calendar = calendars.find((item) =>
                item.id === draft.businessCalendarId);
              return calendar
                ? `${calendar.code} · ${calendar.name} · ${calendar.timeZone}`
                : "Chưa chọn";
            })(),
          },
        ]} />
      )}
    </SlaFlowShell>
  );
};

export default SlaDefinitionFlow;
