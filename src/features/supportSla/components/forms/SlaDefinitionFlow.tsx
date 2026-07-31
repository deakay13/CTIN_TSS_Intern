import * as React from "react";

import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";

import type { IBusinessCalendar } from "../../models/IBusinessCalendar";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
} from "../../models/ISlaPolicyAdministration";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import styles from "./SlaForms.module.scss";

const TODAY = (): string => new Date().toISOString().slice(0, 10);
const SEVERITY_OPTIONS = ["Critical", "High", "Medium", "Low"]
  .map((value) => ({ value, label: value }));
const CALENDAR_TYPE_OPTIONS = [
  { value: "AlwaysOn", label: "24x7" },
  { value: "BusinessHours", label: "Business hours" },
];
const WARNING_ACTION_OPTIONS = [
  "Warn", "EscalateL1", "EscalateL2", "EscalateL3", "Leadership",
].map((value) => ({ value, label: value }));

const defaultDraft = (): ISlaPolicyDraftInput => ({
  code: "",
  name: "",
  severity: "Medium",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: TODAY(),
  priority: 10,
  isDefault: false,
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
  effectiveFrom: TODAY(),
  effectiveTo: seed.effectiveTo,
  priority: seed.priority,
  isDefault: seed.isDefault,
} : defaultDraft();

export const SlaDefinitionFlow: React.FC<{
  open: boolean;
  seed?: ISlaPolicyAdministrationRecord;
  calendars: readonly IBusinessCalendar[];
  onCancel: () => void;
  onPublish: (command: ISlaPublishCommand) => Promise<boolean>;
}> = ({ open, seed, calendars, onCancel, onPublish }) => {
  const [step, setStep] = React.useState(0);
  const [draft, setDraft] = React.useState<ISlaPolicyDraftInput>(defaultDraft);
  const [warningPercent, setWarningPercent] = React.useState(70);
  const [warningAction, setWarningAction] = React.useState("Warn");
  const [recipients, setRecipients] = React.useState("teamlead@mock.local");
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDraft(toDraft(seed));
    setWarningPercent(70);
    setWarningAction("Warn");
    setRecipients("teamlead@mock.local");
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
    draft.effectiveTo < draft.effectiveFrom
    ? "Ngày hết hiệu lực phải sau ngày bắt đầu."
    : undefined;
  const canContinue = step === 0
    ? !!draft.code.trim() && !!draft.name.trim() && !!draft.effectiveFrom &&
      !effectiveError
    : step === 1
      ? draft.responseMinutes > 0 &&
        (draft.resolutionMinutes || 0) > 0 &&
        warningPercent > 0 &&
        warningPercent < 100
      : step === 2
        ? draft.calendarType === "AlwaysOn" || !!draft.businessCalendarId
        : true;
  const nextVersion = (seed?.version || 0) + 1;
  const normalizedCode = draft.code.trim().toUpperCase();

  const submit = async (): Promise<void> => {
    setIsSubmitting(true);
    try {
      const command: ISlaPublishCommand = seed
        ? {
          intent: "CreateNewVersion",
          sourcePolicyId: seed.id,
          draft: { ...draft, code: normalizedCode },
        }
        : {
          intent: "CreateNewCode",
          draft: { ...draft, code: normalizedCode },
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
        ? "Published version là immutable. Biểu mẫu tạo một item version mới từ snapshot hiện tại."
        : "Khai báo đầy đủ policy trước khi publish vào SLA catalog."}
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
      submitLabel="Publish version"
      title={seed ? `Tạo version mới cho ${seed.code}` : "Tạo SLA Definition"}
    >
      {step === 0 && (
        <div className={styles.formGrid}>
          <CustomTextField
            disabled={!!seed}
            label="Mã SLA"
            required
            value={draft.code}
            onChange={(value) => updateDraft({
              code: value.trimStart().toUpperCase(),
            })}
          />
          <CustomTextField
            label="Tên SLA"
            required
            value={draft.name}
            onChange={(value) => updateDraft({ name: value })}
          />
          <DropdownField
            label="Severity"
            options={SEVERITY_OPTIONS}
            required
            value={draft.severity}
            onChange={(value) => updateDraft({
              severity: value as ISlaPolicyDraftInput["severity"],
            })}
          />
          <CustomTextField
            label="Ngày hiệu lực"
            required
            type="date"
            value={draft.effectiveFrom}
            onChange={(value) => updateDraft({ effectiveFrom: value })}
          />
          <CustomTextField
            error={effectiveError}
            label="Ngày hết hiệu lực"
            type="date"
            value={draft.effectiveTo || ""}
            onChange={(value) => updateDraft({
              effectiveTo: value || undefined,
            })}
          />
          <CustomTextField
            label="Priority"
            required
            type="number"
            value={String(draft.priority)}
            onChange={(value) => updateDraft({ priority: Number(value) })}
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
          <CustomTextField label="First response (phút)" required type="number" value={String(draft.responseMinutes)} onChange={(value) => updateDraft({ responseMinutes: Number(value) })} />
          <CustomTextField label="Resolution (phút)" required type="number" value={String(draft.resolutionMinutes || "")} onChange={(value) => updateDraft({ resolutionMinutes: Number(value) })} />
          <CustomTextField label="Onsite (phút)" type="number" value={String(draft.onsiteMinutes || "")} onChange={(value) => updateDraft({ onsiteMinutes: Number(value) || undefined })} />
          <CustomTextField label="Workaround (phút)" type="number" value={String(draft.workaroundMinutes || "")} onChange={(value) => updateDraft({ workaroundMinutes: Number(value) || undefined })} />
          <CustomTextField label="Chu kỳ cập nhật (phút)" type="number" value={String(draft.updateMinutes || "")} onChange={(value) => updateDraft({ updateMinutes: Number(value) || undefined })} />
          <CustomTextField label="Ngưỡng cảnh báo (%)" required type="number" value={String(warningPercent)} onChange={(value) => { setWarningPercent(Number(value)); setIsDirty(true); }} />
          <DropdownField label="Warning action" options={WARNING_ACTION_OPTIONS} value={warningAction} onChange={(value) => { setWarningAction(value); setIsDirty(true); }} />
          <InlineAlert message="Threshold chi tiết được quản lý tại Warning Policy; bước này chỉ preview trước khi publish." type="info" />
        </div>
      )}

      {step === 2 && (
        <div className={styles.formGrid}>
          <DropdownField
            label="Loại lịch"
            options={CALENDAR_TYPE_OPTIONS}
            required
            value={draft.calendarType}
            onChange={(value) => updateDraft({
              calendarType: value as ISlaPolicyDraftInput["calendarType"],
              businessCalendarId: undefined,
            })}
          />
          {draft.calendarType === "BusinessHours" && (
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
                businessCalendarId: Number(value) || undefined,
              })}
            />
          )}
          <CustomTextField
            label="Nhóm nhận cảnh báo"
            value={recipients}
            onChange={(value) => {
              setRecipients(value);
              setIsDirty(true);
            }}
          />
          <InlineAlert
            message={`Version dự kiến v${nextVersion}; khóa duy nhất ${normalizedCode || "SLA-CODE"}-${nextVersion}. Recipient đang đi qua mock/gateway chờ module ADM/MDM.`}
            type="info"
          />
        </div>
      )}

      {step === 3 && (
        <SlaReviewGrid items={[
          {
            label: "Mã / version",
            value: `${normalizedCode} · v${nextVersion}`,
          },
          {
            label: "SlaCodeVersion",
            value: `${normalizedCode}-${nextVersion}`,
          },
          { label: "Severity", value: draft.severity },
          {
            label: "Response / Resolution",
            value: `${draft.responseMinutes}m / ${draft.resolutionMinutes}m`,
          },
          {
            label: "Calendar",
            value: draft.calendarType === "AlwaysOn"
              ? "24x7"
              : calendars.find((item) =>
                item.id === draft.businessCalendarId)?.name || "Chưa chọn",
          },
          {
            label: "Hiệu lực / priority",
            value: `${draft.effectiveFrom} · ${draft.priority}`,
          },
          {
            label: "Cảnh báo / recipients",
            value: `${warningPercent}% · ${warningAction} · ${recipients}`,
          },
        ]} />
      )}
    </SlaFlowShell>
  );
};

export default SlaDefinitionFlow;
