import * as React from "react";

import styles from "../styles/FormControls.module.scss";

export interface ITextareaOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ITextareaProps {
  label: string;
  required?: boolean;
  value?: string;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  error?: string;
  select?: boolean;
  options?: ITextareaOption[];
  placeholderOption?: string;
  onChange?: (value: string) => void;
  className?: string;
  rows?: number;
}

const Textarea: React.FC<ITextareaProps> = ({
  label,
  required,
  value = "",
  placeholder,
  type = "text",
  disabled,
  error,
  select,
  options = [],
  placeholderOption,
  onChange,
  className,
  rows = 4,
}) => {
  const handleChange = (
    event: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    onChange?.(event.target.value);
  };

  const controlClassName = [
    styles.inputControl,
    error ? styles.inputControlError : "",
  ]
    .filter(Boolean)
    .join(" ");
  const wrapperClassName = [styles.fieldGroup, className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClassName}>
      <label className={styles.fieldLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
      </label>
      {select ? (
        <select
          className={controlClassName}
          value={value}
          onChange={handleChange}
          disabled={disabled}
        >
          <option value="">{placeholderOption ?? "Chọn"}</option>
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea
          className={controlClassName}
          value={value}
          placeholder={placeholder}
          onChange={handleChange}
          disabled={disabled}
          rows={rows}
        />
      ) : (
        <input
          className={controlClassName}
          value={value}
          placeholder={placeholder}
          onChange={handleChange}
          disabled={disabled}
          type={type}
        />
      )}
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default Textarea;
