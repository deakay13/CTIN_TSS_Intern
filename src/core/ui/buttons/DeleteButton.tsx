import * as React from "react";
import ActionButton, {
  ActionButtonVariant,
  ActionButtonSize,
} from "./ActionButton";
import { ConfirmDialog } from "@core/ui/fields";
import styles from "./DeleteButton.module.scss";

export interface IDeleteButtonProps {
  onClick?: (item?: any) => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  iconName?: string;
  label?: string;
  buttonType?: "button" | "submit" | "reset";
  item?: any; // Optional item data to pass to onClick
  confirmDialog?: {
    title?: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
  };
  showConfirmDialog?: boolean; // Set to false to skip confirmation
}

const DeleteButton: React.FC<IDeleteButtonProps> = ({
  onClick,
  disabled = false,
  loading = false,
  className,
  "aria-label": ariaLabel,
  title,
  variant = "icon",
  size = "medium",
  iconName = "Delete",
  label,
  buttonType = "button",
  item,
  confirmDialog,
  showConfirmDialog = true,
}) => {
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleDeleteClick = React.useCallback(async () => {
    if (showConfirmDialog) {
      setIsDialogOpen(true);
    } else {
      if (onClick) {
        setIsDeleting(true);
        try {
          await onClick(item);
        } finally {
          setIsDeleting(false);
        }
      }
    }
  }, [onClick, item, showConfirmDialog]);

  const handleConfirmDelete = React.useCallback(async () => {
    if (onClick) {
      setIsDeleting(true);
      try {
        await onClick(item);
      } finally {
        setIsDeleting(false);
        setIsDialogOpen(false);
      }
    }
  }, [onClick, item]);

  const handleCancelDelete = React.useCallback(() => {
    if (!isDeleting) {
      setIsDialogOpen(false);
    }
  }, [isDeleting]);

  const getDefaultLabel = React.useCallback(() => {
    switch (variant) {
      case "full":
        return "Xóa";
      case "ghost":
        return "Xóa";
      case "icon":
      default:
        return undefined;
    }
  }, [variant]);

  const getDefaultTitle = React.useCallback(() => {
    switch (variant) {
      case "icon":
        return "Xóa";
      default:
        return label || getDefaultLabel();
    }
  }, [variant, label, getDefaultLabel]);

  const buttonClassName = React.useMemo(() => {
    const classes = [styles.deleteButton];
    if (className) {
      classes.push(className);
    }
    return classes.join(" ");
  }, [className]);

  const dialogConfig = React.useMemo(
    () => ({
      title: confirmDialog?.title || "Xác nhận xóa",
      message:
        confirmDialog?.message ||
        "Bạn có chắc chắn muốn xóa mục này? Hành động này không thể hoàn tác.",
      confirmLabel: confirmDialog?.confirmLabel || "Xóa",
      cancelLabel: confirmDialog?.cancelLabel || "Hủy",
    }),
    [confirmDialog],
  );

  return (
    <>
      <ActionButton
        onClick={handleDeleteClick}
        disabled={disabled || isDeleting}
        loading={isDeleting}
        className={buttonClassName}
        aria-label={ariaLabel || getDefaultTitle()}
        title={title || getDefaultTitle()}
        variant={variant}
        size={size}
        iconName={iconName}
        label={label || getDefaultLabel()}
        buttonType={buttonType}
      />

      {showConfirmDialog && (
        <ConfirmDialog
          open={isDialogOpen}
          title={dialogConfig.title}
          subText={dialogConfig.message}
          confirmLabel={isDeleting ? "Đang xóa..." : dialogConfig.confirmLabel}
          cancelLabel={dialogConfig.cancelLabel}
          confirmDisabled={isDeleting}
          cancelDisabled={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={handleCancelDelete}
        />
      )}
    </>
  );
};

export default React.memo(DeleteButton);
