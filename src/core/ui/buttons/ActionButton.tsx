import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./ActionButton.module.scss";

export type ActionButtonVariant = "icon" | "full" | "ghost" | "explanation";
export type ActionButtonSize = "small" | "medium" | "large";

export interface IActionButtonProps {
  onClick: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
  variant: ActionButtonVariant;
  size?: ActionButtonSize;
  iconName: string;
  label?: string;
  buttonType?: "button" | "submit" | "reset";
}

const ActionButton: React.FC<IActionButtonProps> = ({
  onClick,
  disabled = false,
  loading = false,
  className,
  "aria-label": ariaLabel,
  title,
  variant,
  size = "medium",
  iconName,
  label,
  buttonType = "button",
}) => {
  const handleClick = React.useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (disabled || loading) {
        return;
      }

      await onClick();
    },
    [onClick, disabled, loading],
  );

  const buttonClasses = React.useMemo(() => {
    const classes = [styles.actionButton, styles[variant], styles[size]];

    if (disabled) {
      classes.push(styles.disabled);
    }

    if (loading) {
      classes.push(styles.loading);
    }

    if (className) {
      classes.push(className);
    }

    return classes.filter(Boolean).join(" ");
  }, [variant, size, disabled, loading, className]);

  const renderContent = React.useMemo(() => {
    if (loading) {
      return (
        <>
          <Icon iconName="Spinner" className={styles.spinner} />
          {variant !== "icon" && <span>Đang xử lý...</span>}
        </>
      );
    }

    return (
      <>
        <Icon iconName={iconName} className={styles.icon} />
        {variant !== "icon" && label && <span>{label}</span>}
      </>
    );
  }, [loading, iconName, variant, label]);

  return (
    <button
      type={buttonType}
      onClick={handleClick}
      disabled={disabled || loading}
      className={buttonClasses}
      aria-label={ariaLabel || (variant === "icon" ? title : label)}
      title={title || (variant === "icon" ? label : undefined)}
    >
      {renderContent}
    </button>
  );
};

export default React.memo(ActionButton);
