import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./NotificationPopup.module.scss";
import { NotificationType } from "./useNotification";

export interface INotificationPopupProps {
    show: boolean;
    type: NotificationType;
    message: string;
    onClose: () => void;
    className?: string;
}

/**
 * Reusable Notification Popup Component
 * Displays success, error, warning, or info messages with appropriate styling
 */
export const NotificationPopup: React.FC<INotificationPopupProps> = ({
    show,
    type,
    message,
    onClose,
    className,
}) => {
    if (!show) {
        return null;
    }

    const getIconName = (): string => {
        switch (type) {
            case "success":
                return "CheckMark";
            case "error":
                return "ErrorBadge";
            case "warning":
                return "Warning";
            case "info":
                return "Info";
            default:
                return "Info";
        }
    };

    return (
        <div className={`${styles.notificationPopup} ${styles[type]} ${className || ""}`}>
            <div className={styles.notificationContent}>
                <Icon iconName={getIconName()} />
                <span>{message}</span>
            </div>
            <button type="button" className={styles.notificationClose} onClick={onClose}>
                <Icon iconName="Cancel" />
            </button>
        </div>
    );
};

export default NotificationPopup;
