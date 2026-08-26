import * as React from "react";

import { ActionButton, DeleteButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import TimeField from "@core/ui/TimeField/TimeField";

import {
  BUSINESS_CALENDAR_STATUSES,
  BUSINESS_WEEKDAYS,
  type BusinessCalendarStatus,
  type BusinessWeekday,
  type IBusinessCalendar,
  type IBusinessCalendarHoliday,
  type IBusinessWorkingPeriod,
} from "../../models/IBusinessCalendar";
import {
  businessCalendarDateRangesOverlap,
  validateBusinessCalendarDateRange,
  type BusinessCalendarDateRangeError,
} from "../../policies/BusinessCalendarDateRangePolicy";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaCatalogStatusLabel } from "../SlaUiLabels";
import styles from "../../styles/SlaForms.module.scss";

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
  "Asia/Ho_Chi_Minh",
  "UTC",
  "Asia/Singapore",
].map((value) => ({ value, label: value }));
const STATUS_OPTIONS = BUSINESS_CALENDAR_STATUSES.map((value) => ({
  value,
  label: slaCatalogStatusLabel(value),
}));
const DAY_RANGE_ERROR_MESSAGES: Record<BusinessCalendarDateRangeError, string> = {
  required: "Ngày bắt đầu và ngày kết thúc là bắt buộc.",
  invalid: "Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.",
  reversed: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
};

const defaultPeriods = (): IBusinessWorkingPeriod[] =>
  BUSINESS_WEEKDAYS.slice(0, 5).map((weekday) => ({
    weekday,
    startMinuteOfDay: 8 * 60,
    endMinuteOfDay: 17 * 60,
  }));

const emptyCalendar = (): IBusinessCalendar => ({
  id: 0,
  code: "",
  name: "",
  timeZone: "Asia/Ho_Chi_Minh",
  workingPeriods: defaultPeriods(),
  holidays: [],
  specialWorkdays: [],
  status: "Draft",
  isActive: false,
});

const timeToMinute = (value: string): number => {
  const parts = value.split(":").map(Number);
  return parts[0] * 60 + parts[1];
};
const minuteToTime = (value: number): string =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

const statusOf = (calendar: IBusinessCalendar): BusinessCalendarStatus =>
  calendar.status || (calendar.isActive ? "Published" : "Draft");

const dayEntries = (
  calendar: IBusinessCalendar,
): readonly (IBusinessCalendarHoliday & { dayType: "Holiday" | "SpecialWorkday" })[] => [
  ...calendar.holidays.map((holiday) => ({ ...holiday, dayType: "Holiday" as const })),
  ...(calendar.specialWorkdays || []).map((holiday) => ({ ...holiday, dayType: "SpecialWorkday" as const })),
];

export const BusinessCalendarFlow: React.FC<{
  open: boolean;
  seed?: IBusinessCalendar;
  onCancel: () => void;
  onSave: (calendar: IBusinessCalendar) => Promise<boolean>;
}> = ({ open, seed, onCancel, onSave }) => {
  const [calendar, setCalendar] = React.useState<IBusinessCalendar>(emptyCalendar);
  const [periods, setPeriods] = React.useState<readonly IBusinessWorkingPeriod[]>(defaultPeriods());
  const [periodWeekday, setPeriodWeekday] = React.useState<BusinessWeekday>("Monday");
  const [periodStart, setPeriodStart] = React.useState("08:00");
  const [periodEnd, setPeriodEnd] = React.useState("17:00");
  const [periodError, setPeriodError] = React.useState<string>();
  const [dayType, setDayType] = React.useState<"Holiday" | "SpecialWorkday">("Holiday");
  const [dayDate, setDayDate] = React.useState("");
  const [dayEndDate, setDayEndDate] = React.useState("");
  const [dayName, setDayName] = React.useState("");
  const [dayError, setDayError] = React.useState<string>();
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const source = seed ? { ...seed, status: statusOf(seed) } : emptyCalendar();
    const sourcePeriods = source.workingPeriods.length
      ? source.workingPeriods.map((period) => ({ ...period }))
      : defaultPeriods();
    setCalendar({ ...source, isActive: statusOf(source) === "Published" });
    setPeriods(sourcePeriods);
    setPeriodWeekday(sourcePeriods[0]?.weekday || "Monday");
    setPeriodStart(sourcePeriods[0] ? minuteToTime(sourcePeriods[0].startMinuteOfDay) : "08:00");
    setPeriodEnd(sourcePeriods[0] ? minuteToTime(sourcePeriods[0].endMinuteOfDay) : "17:00");
    setPeriodError(undefined);
    setDayType("Holiday");
    setDayDate("");
    setDayEndDate("");
    setDayName("");
    setDayError(undefined);
    setIsDirty(false);
    setAttemptedSubmit(false);
  }, [open, seed]);

  const updateCalendar = (patch: Partial<IBusinessCalendar>): void => {
    setCalendar((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const candidate: IBusinessCalendar = {
    ...calendar,
    status: statusOf(calendar),
    isActive: statusOf(calendar) === "Published",
    workingPeriods: periods,
  };
  const canSubmit = !!candidate.code.trim() &&
    !!candidate.name.trim() &&
    !!candidate.timeZone.trim() &&
    periods.length > 0 &&
    !periodError &&
    !!candidate.status;

  const addPeriod = (): void => {
    const startMinute = timeToMinute(periodStart);
    const endMinute = timeToMinute(periodEnd);
    if (startMinute >= endMinute) {
      setPeriodError("Giờ kết thúc phải sau giờ bắt đầu.");
      return;
    }
    if (periods.some((period) =>
      period.weekday === periodWeekday &&
      startMinute < period.endMinuteOfDay &&
      endMinute > period.startMinuteOfDay)) {
      setPeriodError("Các khung giờ trong cùng một ngày không được chồng lấn.");
      return;
    }
    setPeriods((current) => [...current, {
      weekday: periodWeekday,
      startMinuteOfDay: startMinute,
      endMinuteOfDay: endMinute,
    }]);
    setPeriodError(undefined);
    setIsDirty(true);
  };

  const addDay = (): void => {
    const missingFields: string[] = [];
    if (!dayDate) missingFields.push("ngày bắt đầu");
    if (!dayEndDate) missingFields.push("ngày kết thúc");
    if (!dayName.trim()) missingFields.push("tên ngày");
    if (missingFields.length) {
      setDayError(`Vui lòng nhập ${missingFields.join(", ")}.`);
      return;
    }

    const dateRangeError = validateBusinessCalendarDateRange(dayDate, dayEndDate);
    if (dateRangeError) {
      setDayError(DAY_RANGE_ERROR_MESSAGES[dateRangeError]);
      return;
    }

    const duplicate = dayEntries(calendar).find((day) =>
      businessCalendarDateRangesOverlap(dayDate, dayEndDate, day.date, day.endDate));
    if (duplicate) {
      setDayError(`Khoảng ngày ${dayDate} - ${dayEndDate} bị trùng với ngày ${duplicate.date}${duplicate.endDate && duplicate.endDate !== duplicate.date ? ` - ${duplicate.endDate}` : ""}.`);
      return;
    }

    const entry: IBusinessCalendarHoliday = {
      date: dayDate,
      endDate: dayEndDate,
      name: dayName.trim(),
    };
    updateCalendar(dayType === "Holiday"
      ? { holidays: [...calendar.holidays, entry] }
      : { specialWorkdays: [...(calendar.specialWorkdays || []), entry] });
    setDayDate("");
    setDayEndDate("");
    setDayName("");
    setDayError(undefined);
  };

  const submit = async (): Promise<void> => {
    setAttemptedSubmit(true);
    if (!canSubmit) return;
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
      canContinue
      currentStep={0}
      description="Thiết lập mã, múi giờ, khung giờ hoạt động và ngày nghỉ dùng để cộng/trừ thời gian SLA."
      flowId="SLA-CALENDAR"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={() => undefined}
      onSubmit={() => { void submit(); }}
      open={open}
      singlePage
      steps={[]}
      submitLabel={seed ? "Cập nhật" : "Tạo lịch chính sách"}
      title={seed ? "Chỉnh sửa lịch chính sách" : "Tạo lịch chính sách"}
    >
      <div className={styles.formSections}>
        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Thông tin chung</h3>
            <p>Mã và tên là thông tin định danh riêng của lịch chính sách.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              disabled={!!seed && !!calendar.code}
              label="Mã lịch chính sách"
              required
              value={calendar.code}
              error={attemptedSubmit && !calendar.code.trim() ? "Vui lòng nhập Mã lịch chính sách." : undefined}
              onChange={(value) => updateCalendar({ code: value.trimStart().toUpperCase() })}
            />
            <CustomTextField
              label="Tên lịch chính sách"
              required
              value={calendar.name}
              error={attemptedSubmit && !calendar.name.trim() ? "Vui lòng nhập Tên lịch chính sách." : undefined}
              onChange={(value) => updateCalendar({ name: value })}
            />
            <DropdownField
              label="Mã múi giờ"
              options={TIMEZONE_OPTIONS}
              required
              value={calendar.timeZone}
              error={attemptedSubmit && !calendar.timeZone.trim() ? "Vui lòng chọn Múi giờ." : undefined}
              onChange={(value) => updateCalendar({ timeZone: value })}
            />
            <DropdownField
              label="Trạng thái"
              options={STATUS_OPTIONS}
              required
              value={statusOf(calendar)}
              error={attemptedSubmit && !statusOf(calendar) ? "Vui lòng chọn Trạng thái." : undefined}
              onChange={(value) => updateCalendar({
                status: value as BusinessCalendarStatus,
                isActive: value === "Published",
              })}
            />
          </div>
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Khung giờ hoạt động</h3>
            <p>Thêm một hoặc nhiều khung giờ cho từng ngày trong tuần.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              label="Thứ"
              options={BUSINESS_WEEKDAYS.map((weekday) => ({
                value: weekday,
                label: WEEKDAY_LABEL[weekday],
              }))}
              required
              value={periodWeekday}
              onChange={(value) => {
                setPeriodWeekday(value as BusinessWeekday);
                setPeriodError(undefined);
              }}
            />
            <TimeField
              label="Bắt đầu"
              value={periodStart}
              onChange={(value) => {
                setPeriodStart(value);
                setPeriodError(undefined);
              }}
            />
            <TimeField
              error={periodError}
              label="Kết thúc"
              value={periodEnd}
              onChange={(value) => {
                setPeriodEnd(value);
                setPeriodError(undefined);
              }}
            />
          </div>
          <div className={styles.holidayActions}>
            <ActionButton iconName="Add" label="Thêm khung giờ" onClick={addPeriod} variant="ghost" />
          </div>
          <ul className={styles.holidayList}>
            {periods.map((period, index) => (
              <li key={`${period.weekday}-${period.startMinuteOfDay}-${period.endMinuteOfDay}-${index}`}>
                <span>
                  {WEEKDAY_LABEL[period.weekday]} · {minuteToTime(period.startMinuteOfDay)}–{minuteToTime(period.endMinuteOfDay)}
                </span>
                <DeleteButton
                  confirmDialog={{
                    title: "Xóa khung giờ?",
                    message: "Xóa khung giờ này khỏi lịch chính sách hiện tại?",
                  }}
                  label="Xóa"
                  variant="ghost"
                  onClick={() => {
                    setPeriods((current) => current.filter((_, itemIndex) => itemIndex !== index));
                    setIsDirty(true);
                  }}
                />
              </li>
            ))}
          </ul>
          {!periods.length && (
            <div className={styles.infoBox} role="alert">
              Lịch chính sách phải có ít nhất một khung giờ trước khi phát hành.
            </div>
          )}
        </section>

        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Ngày nghỉ và ngày làm bù</h3>
            <p>Mỗi khoảng ngày được lưu thành một dòng. Ngày nghỉ không tính SLA, ngày làm bù được ưu tiên theo cấu hình lịch.</p>
          </div>
          <div className={styles.formGrid}>
            <DropdownField
              label="Loại ngày"
              options={[
                { value: "Holiday", label: "Ngày nghỉ lễ" },
                { value: "SpecialWorkday", label: "Ngày làm bù" },
              ]}
              value={dayType}
              onChange={(value) => {
                setDayType(value as "Holiday" | "SpecialWorkday");
                setDayError(undefined);
              }}
            />
            <CustomTextField
              label="Ngày bắt đầu"
              required
              type="date"
              value={dayDate}
              onChange={(value) => {
                setDayDate(value);
                setDayError(undefined);
              }}
            />
            <CustomTextField
              label="Ngày kết thúc"
              required
              type="date"
              value={dayEndDate}
              onChange={(value) => {
                setDayEndDate(value);
                setDayError(undefined);
              }}
            />
            <CustomTextField
              label="Tên ngày"
              required
              value={dayName}
              onChange={(value) => {
                setDayName(value);
                setDayError(undefined);
              }}
            />
          </div>
          {dayError && <div className={styles.infoBox} role="alert">{dayError}</div>}
          <div className={styles.holidayActions}>
            <ActionButton
              disabled={!dayDate || !dayEndDate || !dayName.trim()}
              iconName="Add"
              label="Thêm ngày"
              onClick={addDay}
              variant="ghost"
            />
          </div>
          <ul className={styles.holidayList}>
            {dayEntries(calendar).map((day) => (
              <li key={`${day.dayType}-${day.date}-${day.endDate || day.date}-${day.name}`}>
                <span>{day.date}{day.endDate && day.endDate !== day.date ? ` – ${day.endDate}` : ""} · {day.name} ({day.dayType === "Holiday" ? "Nghỉ lễ" : "Làm bù"})</span>
                <DeleteButton
                  confirmDialog={{
                    title: "Xóa ngày?",
                    message: `Xóa ${day.name} khỏi lịch chính sách hiện tại?`,
                  }}
                  label="Xóa"
                  variant="ghost"
                  onClick={() => updateCalendar(day.dayType === "Holiday"
                    ? { holidays: calendar.holidays.filter((item) => item.date !== day.date || item.endDate !== day.endDate || item.name !== day.name) }
                    : { specialWorkdays: (calendar.specialWorkdays || []).filter((item) => item.date !== day.date || item.endDate !== day.endDate || item.name !== day.name) })}
                />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default BusinessCalendarFlow;
