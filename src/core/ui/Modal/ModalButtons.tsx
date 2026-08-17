import * as React from "react";
import { Spinner, SpinnerSize } from "@fluentui/react";
import styles from "./Modal.module.scss";

export interface IModalFooterProps {
    children: React.ReactNode;
    /** Alignment of footer buttons */
    align?: "left" | "center" | "right" | "space-between";
    /** Additional class name */
    className?: string;
}

/**
 * Pre-styled footer buttons for Modal
 * Use these for consistent button styling in modal footers
 */

export interface IModalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    /** Button variant */
    variant?: "primary" | "secondary" | "danger" | "ghost";
    /** Loading state */
    loading?: boolean;
    /** Icon name (Fluent UI) */
    icon?: string;
}

const buttonStyles: Record<string, React.CSSProperties> = {
    primary: {
        background: "linear-gradient(135deg, #006aad 0%, #004a7a 100%)",
        color: "#ffffff",
        border: "1px solid transparent",
    },
    secondary: {
        background: "#ffffff",
        color: "#334155",
        border: "1px solid #cbd5e1",
    },
    danger: {
        background: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)",
        color: "#ffffff",
        border: "1px solid transparent",
    },
    ghost: {
        background: "transparent",
        color: "#64748b",
        border: "1px solid #e2e8f0",
    },
};

/**
 * Modal Button Component
 * Pre-styled button for use in modal footers
 */
export const ModalButton: React.FC<IModalButtonProps> = ({
    variant = "secondary",
    loading = false,
    icon,
    children,
    disabled,
    style,
    className,
    ...props
}) => {
    const variantStyle = buttonStyles[variant] || buttonStyles.secondary;

    return (
        <button type="button"
            {...props}
            className={className}
            disabled={disabled || loading}
            style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "8px 16px",
                borderRadius: "6px",
                fontSize: "14px",
                fontWeight: 500,
                minHeight: "36px",
                transition: "all 0.2s ease",
                boxSizing: "border-box",
                ...variantStyle,
                opacity: disabled || loading ? 0.6 : 1,
                cursor: disabled || loading ? "not-allowed" : "pointer",
                ...style,
            }}
        >
            {loading ? (
                <Spinner
                    size={SpinnerSize.xSmall}
                    styles={{
                        root: { marginRight: 8, display: "inline-flex", verticalAlign: "middle" },
                        circle: {
                            borderColor: `${(variant === "primary" || variant === "danger" || (style && (style as any).color === "#ffffff")) ? "#ffffff" : "#0078d4"} ${(variant === "primary" || variant === "danger" || (style && (style as any).color === "#ffffff")) ? "#ffffff" : "#0078d4"} transparent transparent`,
                            borderWidth: 2,
                        },
                    }}
                />
            ) : null}
            {children}
        </button>
    );
};

/**
 * Primary action button for modals
 */
export const ModalPrimaryButton: React.FC<Omit<IModalButtonProps, "variant">> = (props) => (
    <ModalButton variant="primary" {...props} />
);

/**
 * Secondary/cancel button for modals
 */
export const ModalSecondaryButton: React.FC<Omit<IModalButtonProps, "variant">> = (props) => (
    <ModalButton variant="secondary" {...props} />
);

/**
 * Danger/destructive action button for modals
 */
export const ModalDangerButton: React.FC<Omit<IModalButtonProps, "variant">> = (props) => (
    <ModalButton variant="danger" {...props} />
);

export default ModalButton;
