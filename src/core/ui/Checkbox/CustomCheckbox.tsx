import * as React from "react";
import styles from "./CustomCheckbox.module.scss";

export interface ICustomCheckboxProps {
    checked?: boolean;
    indeterminate?: boolean;
    disabled?: boolean;
    onChange?: (
        ev?: React.FormEvent<HTMLElement | HTMLInputElement>,
        checked?: boolean,
    ) => void;
    className?: string;
    ariaLabel?: string;
}

export const CustomCheckbox: React.FC<ICustomCheckboxProps> = ({
    checked = false,
    indeterminate = false,
    disabled = false,
    onChange,
    className,
    ariaLabel,
}) => {
    const handleClick = React.useCallback(
        (e: React.MouseEvent<HTMLLabelElement>) => {
            if (disabled) return;
            e.preventDefault();
            e.stopPropagation();
            if (onChange) {
                onChange(e as any, !checked);
            }
        },
        [disabled, onChange, checked],
    );

    const handleKeyDown = React.useCallback(
        (e: React.KeyboardEvent<HTMLLabelElement>) => {
            if (disabled) return;
            if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                if (onChange) {
                    onChange(e as any, !checked);
                }
            }
        },
        [disabled, onChange, checked],
    );

    const boxClass = [
        styles.checkboxBox,
        checked && !indeterminate ? styles.checked : "",
        indeterminate ? styles.indeterminate : "",
    ]
        .filter(Boolean)
        .join(" ");

    const wrapperClass = [
        styles.checkboxWrapper,
        disabled ? styles.disabled : "",
        className || "",
    ]
        .filter(Boolean)
        .join(" ");

    return (
        <label
            className={wrapperClass}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            role="checkbox"
            aria-checked={indeterminate ? "mixed" : checked}
            aria-disabled={disabled}
            aria-label={ariaLabel}
            tabIndex={disabled ? -1 : 0}
        >
            <input
                type="checkbox"
                className={styles.checkboxInput}
                checked={checked}
                disabled={disabled}
                onChange={() => { }}
                tabIndex={-1}
            />
            <span className={boxClass}>
                <svg
                    className={styles.checkmark}
                    viewBox="0 0 12 12"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path
                        d="M10 3L4.5 8.5L2 6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
                <span className={styles.indeterminateMark} />
            </span>
        </label>
    );
};
