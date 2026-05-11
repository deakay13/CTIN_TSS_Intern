import * as React from 'react';

import styles from '../styles/FormControls.module.scss';

export interface ICustomTextFieldOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ICustomTextFieldProps {
  label: string;
  required?: boolean;
  value?: string;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  readOnly?: boolean;
  error?: string;
  select?: boolean;
  options?: ICustomTextFieldOption[];
  placeholderOption?: string;
  multiline?: boolean;
  rows?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  onChange?: (value: string) => void;
  className?: string;
}

const CustomTextField: React.FC<ICustomTextFieldProps> = ({
  label,
  required,
  value = '',
  placeholder,
  type = 'text',
  disabled,
  readOnly,
  error,
  select,
  options = [],
  placeholderOption,
  multiline,
  rows = 4,
  inputMode,
  onChange,
  className
}) => {
  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    onChange?.(event.target.value);
  };

  const controlClassName = [styles.inputControl, error ? styles.inputControlError : ''].filter(Boolean).join(' ');
  const wrapperClassName = [styles.fieldGroup, className].filter(Boolean).join(' ');

  return (
    <div className={wrapperClassName}>
      <label className={styles.fieldLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
      </label>
      {select ? (
        <select className={controlClassName} value={value} onChange={handleChange} disabled={disabled}>
          <option value="">{placeholderOption ?? 'Chọn'}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      ) : multiline ? (
        <textarea
          className={controlClassName}
          value={value}
          placeholder={placeholder}
          onChange={handleChange}
          disabled={disabled}
          readOnly={readOnly}
          rows={rows}
        />
      ) : (
        <input
          className={controlClassName}
          value={value}
          placeholder={placeholder}
          onChange={handleChange}
          disabled={disabled}
          readOnly={readOnly}
          type={type}
          inputMode={inputMode}
        />
      )}
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default CustomTextField;
