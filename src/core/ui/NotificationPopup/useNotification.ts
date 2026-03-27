import { useState, useCallback } from "react";

export type NotificationType = "success" | "error" | "warning" | "info";

export interface NotificationState {
    show: boolean;
    type: NotificationType;
    message: string;
}

export interface UseNotificationReturn {
    notification: NotificationState;
    showNotification: (type: NotificationType, message: string, autoCloseMs?: number) => void;
    hideNotification: () => void;
}

/**
 * Custom hook for managing notification state
 * @param defaultAutoCloseMs - Default auto-close duration for success notifications (default: 3000ms)
 * @returns notification state and helper functions
 */
export const useNotification = (defaultAutoCloseMs: number = 3000): UseNotificationReturn => {
    const [notification, setNotification] = useState<NotificationState>({
        show: false,
        type: "success",
        message: "",
    });

    const hideNotification = useCallback(() => {
        setNotification((prev) => ({ ...prev, show: false }));
    }, []);

    const showNotification = useCallback(
        (type: NotificationType, message: string, autoCloseMs?: number) => {
            setNotification({ show: true, type, message });

            // Auto close for success notifications
            if (type === "success") {
                const closeDelay = autoCloseMs ?? defaultAutoCloseMs;
                setTimeout(() => {
                    hideNotification();
                }, closeDelay);
            }
        },
        [defaultAutoCloseMs, hideNotification]
    );

    return {
        notification,
        showNotification,
        hideNotification,
    };
};

export default useNotification;
