import * as React from "react";
import styles from "./Spinner.module.scss";

export type SpinnerSize = "small" | "medium" | "large";

export interface ISpinnerProps {
    size?: SpinnerSize;
    label?: string;
    className?: string;
}

export const Spinner: React.FC<ISpinnerProps> = ({
    size = "medium",
    label,
    className,
}) => {
    const sizeClass = size === "small" ? styles.small : size === "large" ? styles.large : "";

    return (
        <div className={`${styles.spinnerWrapper} ${className || ""}`}>
            <div className={`${styles.spinner} ${sizeClass}`} />
            {label && <span className={styles.label}>{label}</span>}
        </div>
    );
};
