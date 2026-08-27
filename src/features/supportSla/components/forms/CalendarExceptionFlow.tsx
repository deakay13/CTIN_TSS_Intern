import * as React from "react";

import { CustomTextField, DropdownField } from "@core/ui/fields";

import {
  CALENDAR_EXCEPTION_DAY_TYPES,
  CALENDAR_EXCEPTION_STATUSES,
  type CalendarExceptionDayType,
  type CalendarExceptionStatus,
  type ICalendarException,
} from "../../models/ICalendarException";
import { validateBusinessCalendarDateRange } from "../../policies/BusinessCalendarDateRangePolicy";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { slaCatalogStatusLabel } from "../SlaUiLabels";
import styles from "../../styles/SlaForms.module.scss";

const DAY_TYPE_OPTIONS = CALENDAR_EXCEPTION_DAY_TYPES.map((value) => ({
  value,
  label: value === "Holiday" ? "Ngày nghỉ lễ" : "Ngày làm bù",
}));

const STATUS_OPTIONS = CALENDAR_EXCEPTION_STATUSES.map((value) => ({
  value,
  label: slaCatalogStatusLabel(value),
}));

const emptyException = (): ICalendarException => ({
  id: 0,
  code: "",
  name: "",
  dayType: "Holiday",
  date: "",
  endDate: "",
  status: "Draft",
  description: "",
});

export const CalendarExceptionFlow: React.FC<{
  open: boolean;
  seed?: ICalendarException;
  onCancel: () => void;
  onSave: (exception: ICalendarException) => Promise<boolean>;
}> = ({ open, seed, onCancel, onSave }) => {
  const [exception, setException] = React.useState<ICalendarException>(emptyException);
  const [isDirty, setIsDirty] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setException(seed ? { ...seed } : emptyException());
    setIsDirty(false);
    setIsSubmitting(false);
    setAttemptedSubmit(false);
  }, [open, seed]);

  const updateException = (patch: Partial<ICalendarException>): void => {
    setException((current) => ({ ...current, ...patch }));
    setIsDirty(true);
  };

  const rangeError = exception.date && exception.endDate
    ? validateBusinessCalendarDateRange(exception.date, exception.endDate)
    : "required";
  const valid = !!exception.code.trim() &&
    !!exception.name.trim() &&
    !!exception.date &&
    !!exception.endDate &&
    !rangeError &&
    !!exception.status;

  const submit = async (): Promise<void> => {
    setAttemptedSubmit(true);
    if (!valid) return;
    setIsSubmitting(true);
    try {
      if (await onSave({
        ...exception,
        code: exception.code.trim().toUpperCase(),
        name: exception.name.trim(),
        description: exception.description?.trim() || undefined,
      })) {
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
      description="Tạo một ngày nghỉ hoặc ngày làm bù dùng chung cho nhiều lịch chính sách."
      flowId="SLA-CALENDAR-EXCEPTION"
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onCancel={onCancel}
      onStepChange={() => undefined}
      onSubmit={() => { void submit(); }}
      open={open}
      singlePage
      steps={[]}
      submitLabel={seed ? "Cập nhật" : "Tạo ngày"}
      title={seed ? "Chỉnh sửa ngày nghỉ/ngày làm bù" : "Tạo ngày nghỉ/ngày làm bù"}
    >
      <div className={styles.formSections}>
        <section className={styles.formSection}>
          <div className={styles.sectionHeader}>
            <h3>Thông tin ngày dùng chung</h3>
            <p>ExceptionName là tên nghiệp vụ; Title của SharePoint chỉ được dùng làm trường tương thích kỹ thuật.</p>
          </div>
          <div className={styles.formGrid}>
            <CustomTextField
              error={attemptedSubmit && !exception.code.trim() ? "Vui lòng nhập mã ngày." : undefined}
              label="Mã ngày"
              required
              value={exception.code}
              onChange={(value) => updateException({ code: value.trimStart().toUpperCase() })}
            />
            <CustomTextField
              error={attemptedSubmit && !exception.name.trim() ? "Vui lòng nhập tên ngày." : undefined}
              label="Tên ngày"
              required
              value={exception.name}
              onChange={(value) => updateException({ name: value })}
            />
            <DropdownField
              label="Loại ngày"
              options={DAY_TYPE_OPTIONS}
              required
              value={exception.dayType}
              onChange={(value) => updateException({ dayType: value as CalendarExceptionDayType })}
            />
            <DropdownField
              label="Trạng thái"
              options={STATUS_OPTIONS}
              required
              value={exception.status}
              onChange={(value) => updateException({ status: value as CalendarExceptionStatus })}
            />
            <CustomTextField
              error={attemptedSubmit && (!exception.date || rangeError === "invalid")
                ? "Vui lòng nhập ngày bắt đầu hợp lệ."
                : undefined}
              label="Ngày bắt đầu"
              required
              type="date"
              value={exception.date}
              onChange={(value) => updateException({
                date: value,
                endDate: exception.endDate || value,
              })}
            />
            <CustomTextField
              error={attemptedSubmit && (!exception.endDate || rangeError === "reversed")
                ? rangeError === "reversed"
                  ? "Ngày kết thúc phải từ ngày bắt đầu trở đi."
                  : "Vui lòng nhập ngày kết thúc."
                : undefined}
              label="Ngày kết thúc"
              required
              type="date"
              value={exception.endDate}
              onChange={(value) => updateException({ endDate: value })}
            />
            <CustomTextField
              className={styles.fullWidth}
              label="Mô tả"
              multiline
              rows={4}
              value={exception.description || ""}
              onChange={(value) => updateException({ description: value })}
            />
          </div>
          {attemptedSubmit && rangeError === "required" && (
            <div className={styles.infoBox} role="alert">Ngày bắt đầu và ngày kết thúc là bắt buộc.</div>
          )}
        </section>
      </div>
      <div className={styles.infoBox} role="status">
        Ngày này có thể được chọn cho nhiều lịch chính sách.
      </div>
    </SlaFlowShell>
  );
};

export default CalendarExceptionFlow;
