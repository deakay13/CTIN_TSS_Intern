import * as React from "react";

import { ActionButton, DeleteButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { MultiSelectDropdown } from "@core/ui";
import TimeField from "@core/ui/TimeField/TimeField";

import {
  BUSINESS_CALENDAR_STATUSES,
  BUSINESS_WEEKDAYS,
  type BusinessCalendarStatus,
  type BusinessWeekday,
  type IBusinessCalendar,
  type IBusinessWorkingPeriod,
} from "../../models/IBusinessCalendar";
import type { ICalendarException } from "../../models/ICalendarException";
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
  exceptions: [],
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

const exceptionToHoliday = (exception: ICalendarException) => ({
  date: exception.date,
  endDate: exception.endDate === exception.date ? undefined : exception.endDate,
  name: exception.name,
});

const exceptionTypeLabel = (exception: ICalendarException): string =>
  exception.dayType === "Holiday" ? "Nghỉ lễ" : "Làm bù";

const exceptionDateLabel = (exception: ICalendarException): string =>
  exception.endDate !== exception.date
    ? `${exception.date} – ${exception.endDate}`
    : exception.date;

export const BusinessCalendarFlow: React.FC<{
  open: boolean;
  seed?: IBusinessCalendar;
  exceptions: readonly ICalendarException[];
  onCancel: () => void;
  onSave: (calendar: IBusinessCalendar) => Promise<boolean>;
}> = ({ open, seed, exceptions, onCancel, onSave }) => {
  const [calendar, setCalendar] = React.useState<IBusinessCalendar>(emptyCalendar);
  const [periods, setPeriods] = React.useState<readonly IBusinessWorkingPeriod[]>(defaultPeriods());
  const [periodWeekday, setPeriodWeekday] = React.useState<BusinessWeekday>("Monday");
  const [periodStart, setPeriodStart] = React.useState("08:00");
  const [periodEnd, setPeriodEnd] = React.useState("17:00");
  const [periodError, setPeriodError] = React.useState<string>();
  const [selectedExceptions, setSelectedExceptions] =
    React.useState<readonly ICalendarException[]>([]);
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
    setSelectedExceptions((source.exceptions || []).map((exception) => ({ ...exception })));
    setIsDirty(false);
    setAttemptedSubmit(false);
  }, [open, seed]);

  const updateCalendar = (patch: Partial<IBusinessCalendar>): void => {
    setCalendar((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const selectedHolidays = selectedExceptions
    .filter((exception) => exception.dayType === "Holiday")
    .map(exceptionToHoliday);
  const selectedSpecialWorkdays = selectedExceptions
    .filter((exception) => exception.dayType === "SpecialWorkday")
    .map(exceptionToHoliday);
  const selectedExceptionError = selectedExceptions.some((exception, index) =>
    selectedExceptions.slice(index + 1).some((other) =>
      exception.dayType === other.dayType &&
      exception.date <= other.endDate &&
      other.date <= exception.endDate));
  const selectedExceptionIds = selectedExceptions.map((exception) => String(exception.id));
  const selectableExceptions = exceptions.filter((exception) =>
    exception.status !== "Archived" || selectedExceptionIds.indexOf(String(exception.id)) >= 0);

  const candidate: IBusinessCalendar = {
    ...calendar,
    status: statusOf(calendar),
    isActive: statusOf(calendar) === "Published",
    workingPeriods: periods,
    exceptions: selectedExceptions,
    holidays: selectedHolidays,
    specialWorkdays: selectedSpecialWorkdays,
  };
  const canSubmit = !!candidate.code.trim() &&
    !!candidate.name.trim() &&
    !!candidate.timeZone.trim() &&
    periods.length > 0 &&
    !periodError &&
    !selectedExceptionError &&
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
      description="Thiết lập mã, múi giờ, khung giờ hoạt động và chọn các ngày nghỉ dùng chung cho lịch chính sách."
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
            <h3>Ngày nghỉ và ngày làm bù dùng chung</h3>
            <p>Chọn các ngày đã tạo trong Danh sách ngày nghỉ. Không tạo mới ngày nghỉ trực tiếp trong lịch chính sách.</p>
          </div>
          <MultiSelectDropdown
            error={attemptedSubmit && selectedExceptionError
              ? "Các khoảng ngày cùng loại không được chồng lấn trong một lịch chính sách."
              : undefined}
            label="Ngày nghỉ/ngày làm bù"
            multiple
            noOptionsText="Chưa có ngày nghỉ hoặc ngày làm bù phù hợp. Hãy tạo ở Danh sách ngày nghỉ."
            options={selectableExceptions.map((exception) => ({
              value: String(exception.id),
              label: exception.name,
              subtitle: `${exception.code} · ${exceptionDateLabel(exception)} · ${exceptionTypeLabel(exception)}`,
            }))}
            placeholder="Chọn ngày nghỉ hoặc ngày làm bù"
            required={false}
            value={selectedExceptionIds}
            onChange={(value) => {
              const ids = Array.isArray(value) ? value : value ? [value] : [];
              setSelectedExceptions(exceptions
                .filter((exception) => ids.indexOf(String(exception.id)) >= 0)
                .map((exception) => ({ ...exception })));
              setIsDirty(true);
            }}
          />
          {attemptedSubmit && selectedExceptionError && (
            <div className={styles.infoBox} role="alert">
              Các khoảng ngày cùng loại không được chồng lấn trong một lịch chính sách.
            </div>
          )}
          <ul className={styles.holidayList}>
            {selectedExceptions.map((exception) => (
              <li key={exception.id}>
                <span>{exceptionDateLabel(exception)} · {exception.name} ({exceptionTypeLabel(exception)})</span>
                <DeleteButton
                  confirmDialog={{
                    title: "Bỏ ngày khỏi lịch?",
                    message: `Bỏ ${exception.name} khỏi lịch chính sách hiện tại?`,
                  }}
                  label="Bỏ chọn"
                  variant="ghost"
                  onClick={() => {
                    setSelectedExceptions((current) => current.filter((item) => item.id !== exception.id));
                    setIsDirty(true);
                  }}
                />
              </li>
            ))}
          </ul>
          {!selectedExceptions.length && (
            <div className={styles.infoBox} role="status">
              Lịch này chưa sử dụng ngày nghỉ hoặc ngày làm bù dùng chung.
            </div>
          )}
        </section>
      </div>
    </SlaFlowShell>
  );
};

export default BusinessCalendarFlow;
