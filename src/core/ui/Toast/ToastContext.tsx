import * as React from "react";
import { IToast, ToastType, ToastPosition } from "./Toast";
import { ToastContainer } from "./ToastContainer";
import { useIsMobile } from "@core/hooks";

// Helper to generate unique IDs
const generateId = (): string => {
    return `toast-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
};

export interface ToastOptions {
    title?: string;
    duration?: number;
    showProgress?: boolean;
    onClose?: () => void;
}

export interface IToastContext {
    /** Show a toast notification */
    toast: (type: ToastType, message: string, options?: ToastOptions) => string;
    /** Show a success toast */
    success: (message: string, options?: ToastOptions) => string;
    /** Show an error toast */
    error: (message: string, options?: ToastOptions) => string;
    /** Show a warning toast */
    warning: (message: string, options?: ToastOptions) => string;
    /** Show an info toast */
    info: (message: string, options?: ToastOptions) => string;
    /** Remove a specific toast by ID */
    removeToast: (id: string) => void;
    /** Remove all toasts */
    removeAllToasts: () => void;
}

export const ToastContext = React.createContext<IToastContext | null>(null);

export interface IToastProviderProps {
    children: React.ReactNode;
    /** Maximum number of toasts to show at once */
    maxToasts?: number;
    /** Position where toasts appear (desktop). On mobile it auto-switches to bottom-center. */
    position?: ToastPosition;
    /** Default duration for toasts in ms */
    defaultDuration?: number;
}

/**
 * Toast Provider Component
 * Provides toast notification functionality to the entire app.
 * Automatically uses bottom-center on mobile for better UX (avoids notch/Dynamic Island).
 */
export const ToastProvider: React.FC<IToastProviderProps> = ({
    children,
    maxToasts = 5,
    position = "top-right",
    defaultDuration = 5000,
}) => {
    const isMobile = useIsMobile();
    // On mobile, bottom-center avoids notch/Dynamic Island and follows native app conventions
    const effectivePosition: ToastPosition = isMobile ? "bottom-center" : position;

    const [toasts, setToasts] = React.useState<IToast[]>([]);

    const removeToast = React.useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const removeAllToasts = React.useCallback(() => {
        setToasts([]);
    }, []);

    const addToast = React.useCallback(
        (type: ToastType, message: string, options?: ToastOptions): string => {
            const id = generateId();
            const newToast: IToast = {
                id,
                type,
                message,
                title: options?.title,
                duration: options?.duration ?? defaultDuration,
                showProgress: options?.showProgress ?? true,
                onClose: options?.onClose,
            };

            setToasts((prev) => {
                const updated = [...prev, newToast];
                // Keep only the most recent toasts if exceeding maxToasts
                if (updated.length > maxToasts) {
                    return updated.slice(-maxToasts);
                }
                return updated;
            });

            return id;
        },
        [maxToasts, defaultDuration]
    );

    const toast = React.useCallback(
        (type: ToastType, message: string, options?: ToastOptions): string => {
            return addToast(type, message, options);
        },
        [addToast]
    );

    const success = React.useCallback(
        (message: string, options?: ToastOptions): string => {
            return addToast("success", message, options);
        },
        [addToast]
    );

    const error = React.useCallback(
        (message: string, options?: ToastOptions): string => {
            return addToast("error", message, { duration: 0, ...options }); // Errors don't auto-dismiss by default
        },
        [addToast]
    );

    const warning = React.useCallback(
        (message: string, options?: ToastOptions): string => {
            return addToast("warning", message, options);
        },
        [addToast]
    );

    const info = React.useCallback(
        (message: string, options?: ToastOptions): string => {
            return addToast("info", message, options);
        },
        [addToast]
    );

    const contextValue = React.useMemo<IToastContext>(
        () => ({
            toast,
            success,
            error,
            warning,
            info,
            removeToast,
            removeAllToasts,
        }),
        [toast, success, error, warning, info, removeToast, removeAllToasts]
    );

    return (
        <ToastContext.Provider value={contextValue}>
            {children}
            <ToastContainer
                toasts={toasts}
                position={effectivePosition}
                onRemoveToast={removeToast}
            />
        </ToastContext.Provider>
    );
};

export default ToastProvider;
