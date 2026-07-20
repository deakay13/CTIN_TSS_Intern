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
  autoResize?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  trailingAction?: React.ReactNode;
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
  autoResize = false,
  inputMode,
  trailingAction,
  onChange,
  className
}) => {
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const resizeTextarea = React.useCallback(() => {
    const textarea = textareaRef.current;
    if (!autoResize || !textarea) return;

    const computed = window.getComputedStyle(textarea);
    const minHeight = Number.parseFloat(computed.minHeight);
    const maxHeight = Number.parseFloat(computed.maxHeight);

    textarea.style.height = "auto";
    const nextHeight = Math.max(
      textarea.scrollHeight,
      Number.isFinite(minHeight) ? minHeight : 0,
    );

    if (Number.isFinite(maxHeight) && maxHeight > 0 && nextHeight > maxHeight) {
      textarea.style.height = `${maxHeight}px`;
      textarea.style.overflowY = "auto";
      return;
    }

    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = "hidden";
  }, [autoResize]);

  React.useEffect(() => {
    resizeTextarea();
  }, [resizeTextarea, value]);

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    onChange?.(event.target.value);
    if (autoResize && event.target instanceof HTMLTextAreaElement) {
      requestAnimationFrame(resizeTextarea);
    }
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
          ref={textareaRef}
          className={controlClassName}
          value={value}
          placeholder={placeholder}
          onChange={handleChange}
          disabled={disabled}
          readOnly={readOnly}
          rows={rows}
        />
      ) : trailingAction ? (
        <div
          className={[
            styles.inputWithTrailingAction,
            error ? styles.inputWithTrailingActionError : '',
          ].filter(Boolean).join(' ')}
          data-input-with-trailing-action
        >
          <input
            className={`${controlClassName} ${styles.inputControlEmbedded}`}
            value={value}
            placeholder={placeholder}
            onChange={handleChange}
            disabled={disabled}
            readOnly={readOnly}
            type={type}
            inputMode={inputMode}
          />
          <div className={styles.inputTrailingAction}>{trailingAction}</div>
        </div>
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
