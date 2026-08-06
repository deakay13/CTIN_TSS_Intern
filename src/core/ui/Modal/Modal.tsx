import * as React from "react";
import { createPortal } from "react-dom";
import { Icon } from "@fluentui/react";
import styles from "./Modal.module.scss";

export type ModalSize = "small" | "medium" | "large" | "xlarge" | "fullscreen";

export interface IModalProps {
    /** Whether the modal is open */
    isOpen: boolean;
    /** Called when the modal should close */
    onClose: () => void;
    /** Modal title */
    title?: string;
    /** Icon name for the header (Fluent UI icon) */
    headerIcon?: string;
    /** Modal size preset */
    size?: ModalSize;
    /** Whether clicking outside closes the modal */
    closeOnOverlayClick?: boolean;
    /** Whether pressing Escape closes the modal */
    closeOnEscape?: boolean;
    /** Whether to show the close button in header */
    showCloseButton?: boolean;
    /** Custom header content (overrides title + icon) */
    customHeader?: React.ReactNode;
    /** Footer content */
    footer?: React.ReactNode;
    /** Additional class name for modal content */
    className?: string;
    /** Minimum width for the modal */
    minWidth?: string;
    /** Children content for modal body */
    children: React.ReactNode;
}

// ... existing code ...

export const Modal: React.FC<IModalProps> = ({
    isOpen,
    onClose,
    title,
    headerIcon,
    size = "medium",
    closeOnOverlayClick = true,
    closeOnEscape = true,
    showCloseButton = true,
    customHeader,
    footer,
    className,
    minWidth,
    children,
}) => {
    const [isClosing, setIsClosing] = React.useState(false);
    const [shouldRender, setShouldRender] = React.useState(isOpen);
    const modalRef = React.useRef<HTMLDivElement>(null);
    const prevIsOpenRef = React.useRef(isOpen);
    const scrollYRef = React.useRef(0); // Store scroll position for iOS body-lock restore

    // Handle open/close state with animation
    React.useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        if (isOpen && !prevIsOpenRef.current) {
            setShouldRender(true);
            setIsClosing(false);
            // iOS Safari fix: position:fixed prevents momentum scroll on background
            scrollYRef.current = window.pageYOffset || document.documentElement.scrollTop;
            document.body.style.overflow = "hidden";
            document.body.style.position = "fixed";
            document.body.style.top = `-${scrollYRef.current}px`;
            document.body.style.width = "100%";
        } else if (!isOpen && prevIsOpenRef.current) {
            setIsClosing(true);
            timer = setTimeout(() => {
                setShouldRender(false);
                setIsClosing(false);
                // Restore body scroll + scroll position
                document.body.style.overflow = "";
                document.body.style.position = "";
                document.body.style.top = "";
                document.body.style.width = "";
                window.scrollTo(0, scrollYRef.current);
            }, 300);
        }

        prevIsOpenRef.current = isOpen;

        return () => {
            if (timer) clearTimeout(timer);
            if (document.body.style.position === "fixed") {
                document.body.style.overflow = "";
                document.body.style.position = "";
                document.body.style.top = "";
                document.body.style.width = "";
            }
        };
    }, [isOpen]);

    // Unique ID for this modal instance
    const modalIdRef = React.useRef(`modal-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);

    const [container] = React.useState<HTMLDivElement | null>(() => {
        if (typeof document !== "undefined" && document.body && typeof document.createElement === "function") {
            const div = document.createElement("div");
            div.id = modalIdRef.current;
            document.body.appendChild(div);
            return div;
        }
        return null;
    });

    // Clean up portal container on unmount
    React.useEffect(() => {
        return () => {
            if (container && container.parentNode) {
                container.parentNode.removeChild(container);
            }
        };
    }, [container]);

    // Focus modal when opened
    React.useEffect(() => {
        if (isOpen && modalRef.current) {
            modalRef.current.focus();
        }
    }, [isOpen]);

    // Handle close
    const handleClose = React.useCallback(() => {
        onClose();
    }, [onClose]);

    // Handle Escape key
    React.useEffect(() => {
        if (!isOpen || !closeOnEscape) return;

        const handleEscapeKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" || e.keyCode === 27) {
                e.preventDefault();
                e.stopPropagation();
                handleClose();
            }
        };

        window.addEventListener("keydown", handleEscapeKey, true);
        return () => {
            window.removeEventListener("keydown", handleEscapeKey, true);
        };
    }, [isOpen, closeOnEscape, handleClose]);

    // Handle overlay click
    const handleOverlayClick = React.useCallback(
        (e: React.MouseEvent<HTMLDivElement>) => {
            if (closeOnOverlayClick && e.target === e.currentTarget) {
                handleClose();
            }
        },
        [closeOnOverlayClick, handleClose]
    );

    // Don't render until we have a container or if not needed
    if (!shouldRender || !container) {
        return null;
    }

    const sizeClass = styles[size] || styles.medium;

    const modalContent = (
        <div
            ref={modalRef}
            className={`${styles.modalOverlay} ${isClosing ? styles.closing : ""}`}
            tabIndex={-1}
            onClick={handleOverlayClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? "modal-title" : undefined}
        >
            <div
                className={`${styles.modalContent} ${sizeClass} ${isClosing ? styles.closing : ""} ${className || ""}`}
                style={minWidth ? { minWidth: minWidth, maxWidth: 'none', width: 'auto' } : undefined}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                {(customHeader || title || showCloseButton) && (
                    <div className={styles.modalHeader}>
                        {customHeader ? (
                            customHeader
                        ) : (
                            <h2 id="modal-title">
                                {headerIcon && (
                                    <Icon iconName={headerIcon} className={styles.headerIcon} />
                                )}
                                {title}
                            </h2>
                        )}
                        {showCloseButton && (
                            <button
                                className={styles.closeButton}
                                onClick={handleClose}
                                aria-label="Đóng"
                                type="button"
                            >
                                <Icon iconName="Cancel" />
                            </button>
                        )}
                    </div>
                )}

                {/* Body */}
                <div className={styles.modalBody}>{children}</div>

                {/* Footer */}
                {footer && <div className={styles.modalFooter}>{footer}</div>}
            </div>
        </div>
    );

    return createPortal(modalContent, container);
};

export default Modal;
