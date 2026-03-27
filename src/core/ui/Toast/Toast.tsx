import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./Toast.module.scss";

export type ToastType = "success" | "error" | "warning" | "info";

export type ToastPosition =
    | "top-right"
    | "top-left"
    | "top-center"
    | "bottom-right"
    | "bottom-left"
    | "bottom-center";

export interface IToast {
    id: string;
    type: ToastType;
    title?: string;
    message: string;
    duration?: number;
    showProgress?: boolean;
    onClose?: () => void;
}

export interface IToastProps extends Omit<IToast, "id"> {
    id: string;
    onRemove: (id: string) => void;
}

const ICON_MAP: Record<ToastType, string> = {
    success: "CheckMark",
    error: "ErrorBadge",
    warning: "Warning",
    info: "Info",
};

/**
 * Individual Toast Component
 * Displays a single toast notification with optional progress bar
 */
export const Toast: React.FC<IToastProps> = ({
    id,
    type,
    title,
    message,
    duration = 5000,
    showProgress = true,
    onRemove,
    onClose,
}) => {
    const [isExiting, setIsExiting] = React.useState(false);
    const [progress, setProgress] = React.useState(100);
    const startTimeRef = React.useRef<number>(Date.now());

    const handleClose = React.useCallback(() => {
        setIsExiting(true);
        setTimeout(() => {
            onRemove(id);
            onClose?.();
        }, 300); // Match animation duration
    }, [id, onRemove, onClose]);

    // Auto dismiss after duration
    React.useEffect(() => {
        if (duration <= 0) return;

        const timer = setTimeout(() => {
            handleClose();
        }, duration);

        return () => clearTimeout(timer);
    }, [duration, handleClose]);

    // Progress bar animation
    React.useEffect(() => {
        if (!showProgress || duration <= 0) return;

        const interval = setInterval(() => {
            const elapsed = Date.now() - startTimeRef.current;
            const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
            setProgress(remaining);
        }, 50);

        return () => clearInterval(interval);
    }, [duration, showProgress]);

    return (
        <div
            className={`${styles.toast} ${styles[type]} ${isExiting ? styles.exiting : ""}`}
            role="alert"
            aria-live="polite"
        >
            <div className={styles.toastIcon}>
                <Icon iconName={ICON_MAP[type]} />
            </div>

            <div className={styles.toastContent}>
                {title && <div className={styles.toastTitle}>{title}</div>}
                <div className={styles.toastMessage}>{message}</div>
            </div>

            <button
                className={styles.toastClose}
                onClick={handleClose}
                aria-label="Đóng thông báo"
                type="button"
            >
                <Icon iconName="Cancel" />
            </button>

            {showProgress && duration > 0 && (
                <div className={styles.progressBar}>
                    <div
                        className={styles.progressFill}
                        style={{ width: `${progress}%` }}
                    />
                </div>
            )}
        </div>
    );
};

export default Toast;
