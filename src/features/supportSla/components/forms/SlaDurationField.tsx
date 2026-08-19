import * as React from "react";

import { CustomTextField } from "@core/ui/fields";

import styles from "../../styles/SlaForms.module.scss";

export interface ISlaDurationFieldProps {
  label: string;
  value?: number;
  required?: boolean;
  onChange: (totalMinutes?: number) => void;
  onValidationChange: (isValid: boolean) => void;
}

interface IDurationParts {
  hours: string;
  minutes: string;
}

const toDurationParts = (value?: number): IDurationParts => {
  if (value === undefined || !Number.isFinite(value) || value < 0) {
    return { hours: "", minutes: "" };
  }

  const totalMinutes = Math.floor(value);
  return {
    hours: String(Math.floor(totalMinutes / 60)),
    minutes: String(totalMinutes % 60),
  };
};

const validateDuration = (
  hours: string,
  minutes: string,
  required: boolean,
): string | undefined => {
  const hoursValue = hours.trim() === "" ? 0 : Number(hours);
  const minutesValue = minutes.trim() === "" ? 0 : Number(minutes);

  if (!Number.isInteger(hoursValue) || hoursValue < 0) {
    return "Giờ phải là số nguyên lớn hơn hoặc bằng 0.";
  }
  if (!Number.isInteger(minutesValue) || minutesValue < 0 || minutesValue > 59) {
    return "Phút phải là số nguyên từ 0 đến 59.";
  }
  if (required && hoursValue * 60 + minutesValue <= 0) {
    return "Thời lượng phải lớn hơn 0 phút.";
  }
  return undefined;
};

export const SlaDurationField: React.FC<ISlaDurationFieldProps> = ({
  label,
  value,
  required = false,
  onChange,
  onValidationChange,
}) => {
  const initialParts = React.useMemo(() => toDurationParts(value), []);
  const [hours, setHours] = React.useState(initialParts.hours);
  const [minutes, setMinutes] = React.useState(initialParts.minutes);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    const next = toDurationParts(value);
    setHours(next.hours);
    setMinutes(next.minutes);
  }, [value]);

  const commit = (nextHours: string, nextMinutes: string): void => {
    setHours(nextHours);
    setMinutes(nextMinutes);

    const nextError = validateDuration(nextHours, nextMinutes, required);
    setError(nextError);
    onValidationChange(!nextError);
    if (nextError) return;

    if (nextHours.trim() === "" && nextMinutes.trim() === "") {
      onChange(undefined);
      return;
    }

    const totalMinutes = Number(nextHours || 0) * 60 + Number(nextMinutes || 0);
    onChange(!required && totalMinutes === 0 ? undefined : totalMinutes);
  };

  return (
    <fieldset className={styles.durationField}>
      <legend>
        {label}
        {required && <span className={styles.requiredMark}>*</span>}
      </legend>
      <div className={styles.durationInputs}>
        <CustomTextField
          inputMode="numeric"
          label="Giờ"
          type="number"
          value={hours}
          onChange={(nextHours) => commit(nextHours, minutes)}
        />
        <CustomTextField
          error={error}
          inputMode="numeric"
          label="Phút"
          type="number"
          value={minutes}
          onChange={(nextMinutes) => commit(hours, nextMinutes)}
        />
      </div>
    </fieldset>
  );
};

export default SlaDurationField;
