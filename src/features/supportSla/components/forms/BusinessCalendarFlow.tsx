import * as React from "react";

import { ActionButton, DeleteButton } from "@core/ui/buttons";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import TimeField from "@core/ui/TimeField/TimeField";

import type {
  BusinessWeekday,
  IBusinessCalendar,
} from "../../models/IBusinessCalendar";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import styles from "./SlaForms.module.scss";

const WEEKDAYS: readonly BusinessWeekday[] = [
  "Monday", "Tuesday", "Wednesday", "Thursday",
  "Friday", "Saturday", "Sunday",
];
const WEEKDAY_LABEL: Record<BusinessWeekday, string> = {
  Monday: "Thứ 2",
  Tuesday: "Thứ 3",
  Wednesday: "Thứ 4",
  Thursday: "Thứ 5",
  Friday: "Thứ 6",
  Saturday: "Thứ 7",
  Sunday: "Chủ nhật",
};
const TIMEZONE_OPTIONS = [
  "Asia/Ho_Chi_Minh", "UTC", "Asia/Singapore",
].map((value) => ({ value, label: value }));

const emptyCalendar = (): IBusinessCalendar => ({
  id: 0,
  code: "",
  name: "",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: [],
  holidays: [],
  isActive: true,
});

const timeToMinute = (value: string): number => {
  const parts = value.split(":").map(Number);
  return parts[0] * 60 + parts[1];
};
const minuteToTime = (value: number): string =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

export const BusinessCalendarFlow: React.FC<{
  open: boolean;
  seed?: IBusinessCalendar;
  onCancel: () => void;
  onSave: (calendar: IBusinessCalendar) => Promise<boolean>;
}> = ({ open, seed, onCancel, onSave }) => {
  const [step, setStep] = React.useState(0);
  const [calendar, setCalendar] =
    React.useState<IBusinessCalendar>(emptyCalendar);
  const [days, setDays] = React.useState<readonly BusinessWeekday[]>([
    "Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
  ]);
  const [start, setStart] = React.useState("08:00");
  const [end, setEnd] = React.useState("17:00");
  const [holidayDate, setHolidayDate] = React.useState("");
  const [holidayName, setHolidayName] = React.useState("");
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const periods = seed?.workingPeriods || [];
    setCalendar(seed ? { ...seed } : emptyCalendar());
    setDays(periods.length
      ? periods.map((period) => period.weekday)
      : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    setStart(periods.length
      ? minuteToTime(periods[0].startMinuteOfDay)
      : "08:00");
    setEnd(periods.length
      ? minuteToTime(periods[0].endMinuteOfDay)
      : "17:00");
    setHolidayDate("");
    setHolidayName("");
    setStep(0);
    setIsDirty(false);
  }, [open, seed]);

  const updateCalendar = (
    patch: Partial<IBusinessCalendar>,
  ): void => {
    setCalendar((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };
  const candidate: IBusinessCalendar = {
    ...calendar,
    workingPeriods: days.map((weekday) => ({
      weekday,
      startMinuteOfDay: timeToMinute(start),
      endMinuteOfDay: timeToMinute(end),
    })),
  };
  const timeError = timeToMinute(start) >= timeToMinute(end)
    ? "Giờ kết thúc phải sau giờ bắt đầu."
    : undefined;
  const valid = !!candidate.code.trim() &&
    !!candidate.name.trim() &&
    days.length > 0 &&
    !timeError;

  const submit = async (): Promise<void> => {
    setIsSubmitting(true);
    try {
      if (await onSave(candidate)) {
        setIsDirty(false);
        onCancel();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SlaFlowShell
      canContinue={valid}
      currentStep={step}
      description="Thiết lập timezone, giờ làm việc và ngày nghỉ dùng để cộng/trừ thời gian SLA."
      flowId="SLA-CALENDAR"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={setStep}
      onSubmit={() => { void submit(); }}
      open={open}
      steps={[
        { id: "identity", label: "Thông tin" },
        { id: "hours", label: "Giờ làm việc" },
        { id: "holidays", label: "Ngày nghỉ" },
        { id: "review", label: "Xác nhận" },
      ]}
      submitLabel="Lưu calendar"
      title={seed ? "Chỉnh sửa Business Calendar" : "Tạo Business Calendar"}
    >
      {step === 0 && (
        <div className={styles.formGrid}>
          <CustomTextField
            label="Mã calendar"
            required
            value={calendar.code}
            onChange={(value) => updateCalendar({
              code: value.trimStart().toUpperCase(),
            })}
          />
          <CustomTextField
            label="Tên calendar"
            required
            value={calendar.name}
            onChange={(value) => updateCalendar({ name: value })}
          />
          <DropdownField
            label="Timezone"
            options={TIMEZONE_OPTIONS}
            required
            value={calendar.timeZone}
            onChange={(value) => updateCalendar({ timeZone: value })}
          />
          <label className={styles.checkField}>
            <CustomCheckbox
              ariaLabel="Calendar đang hoạt động"
              checked={calendar.isActive}
              onChange={(_, checked) => updateCalendar({
                isActive: !!checked,
              })}
            />
            Calendar đang hoạt động
          </label>
        </div>
      )}

      {step === 1 && (
        <div>
          <div className={styles.weekdays}>
            {WEEKDAYS.map((day) => (
              <label className={styles.weekday} key={day}>
                <CustomCheckbox
                  ariaLabel={WEEKDAY_LABEL[day]}
                  checked={days.indexOf(day) >= 0}
                  onChange={(_, checked) => {
                    setDays(checked
                      ? [...days, day]
                      : days.filter((item) => item !== day));
                    setIsDirty(true);
                  }}
                />
                {WEEKDAY_LABEL[day]}
              </label>
            ))}
          </div>
          <div className={styles.formGrid}>
            <TimeField
              label="Bắt đầu"
              value={start}
              onChange={(value) => {
                setStart(value);
                setIsDirty(true);
              }}
            />
            <TimeField
              error={timeError}
              label="Kết thúc"
              value={end}
              onChange={(value) => {
                setEnd(value);
                setIsDirty(true);
              }}
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className={styles.formGrid}>
            <CustomTextField
              label="Ngày nghỉ"
              type="date"
              value={holidayDate}
              onChange={setHolidayDate}
            />
            <CustomTextField
              label="Tên ngày nghỉ"
              value={holidayName}
              onChange={setHolidayName}
            />
          </div>
          <div className={styles.holidayActions}>
            <ActionButton
              disabled={!holidayDate || !holidayName.trim()}
              iconName="Add"
              label="Thêm ngày nghỉ"
              onClick={() => {
                updateCalendar({
                  holidays: [
                    ...calendar.holidays,
                    { date: holidayDate, name: holidayName.trim() },
                  ],
                });
                setHolidayDate("");
                setHolidayName("");
              }}
              variant="ghost"
            />
          </div>
          <ul className={styles.holidayList}>
            {calendar.holidays.map((holiday) => (
              <li key={`${holiday.date}-${holiday.name}`}>
                <span>{holiday.date} · {holiday.name}</span>
                <DeleteButton
                  confirmDialog={{
                    title: "Xóa ngày nghỉ?",
                    message: `Xóa ${holiday.name} khỏi calendar hiện tại?`,
                  }}
                  label="Xóa"
                  variant="ghost"
                  onClick={() => updateCalendar({
                    holidays: calendar.holidays.filter((item) =>
                      item !== holiday),
                  })}
                />
              </li>
            ))}
          </ul>
          <InlineAlert
            message="Working periods/holidays được giữ trong domain adapter. Chỉ bật SharePoint write khi schema live đủ cột."
            type="warning"
          />
        </div>
      )}

      {step === 3 && (
        <SlaReviewGrid items={[
          {
            label: "Calendar",
            value: `${candidate.code} · ${candidate.name}`,
          },
          { label: "Timezone", value: candidate.timeZone },
          {
            label: "Ngày làm việc",
            value: days.map((day) => WEEKDAY_LABEL[day]).join(", "),
          },
          { label: "Khung giờ", value: `${start}–${end}` },
          { label: "Ngày nghỉ", value: `${candidate.holidays.length} ngày` },
          {
            label: "Trạng thái",
            value: candidate.isActive ? "Active" : "Inactive",
          },
        ]} />
      )}
    </SlaFlowShell>
  );
};

export default BusinessCalendarFlow;
