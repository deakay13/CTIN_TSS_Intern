import * as React from "react";
import { createPortal } from "react-dom";
import { Toast, IToast, ToastPosition } from "./Toast";
import styles from "./Toast.module.scss";

export interface IToastContainerProps {
    toasts: IToast[];
    position?: ToastPosition;
    onRemoveToast: (id: string) => void;
}

const POSITION_CLASS_MAP: Record<ToastPosition, string> = {
    "top-right": styles.topRight,
    "top-left": styles.topLeft,
    "top-center": styles.topCenter,
    "bottom-right": styles.bottomRight,
    "bottom-left": styles.bottomLeft,
    "bottom-center": styles.bottomCenter,
};

/**
 * Toast Container Component
 * Renders toasts in a portal at the specified position
 */
export const ToastContainer: React.FC<IToastContainerProps> = ({
    toasts,
    position = "top-right",
    onRemoveToast,
}) => {
    const containerRef = React.useRef<HTMLDivElement | null>(null);

    // Create container element for portal
    React.useEffect(() => {
        const container = document.createElement("div");
        container.id = "toast-container-portal";
        document.body.appendChild(container);
        containerRef.current = container;

        return () => {
            if (containerRef.current) {
                document.body.removeChild(containerRef.current);
            }
        };
    }, []);

    if (!containerRef.current || toasts.length === 0) {
        return null;
    }

    const positionClass = POSITION_CLASS_MAP[position];

    return createPortal(
        <div className={`${styles.toastContainer} ${positionClass}`}>
            {toasts.map((toast) => (
                <Toast
                    key={toast.id}
                    id={toast.id}
                    type={toast.type}
                    title={toast.title}
                    message={toast.message}
                    duration={toast.duration}
                    showProgress={toast.showProgress}
                    onRemove={onRemoveToast}
                    onClose={toast.onClose}
                />
            ))}
        </div>,
        containerRef.current
    );
};

export default ToastContainer;
