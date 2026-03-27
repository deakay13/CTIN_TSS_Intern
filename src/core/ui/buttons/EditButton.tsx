import * as React from 'react';
import ActionButton, { ActionButtonVariant, ActionButtonSize } from './ActionButton';
import styles from './EditButton.module.scss';

export interface IEditButtonProps {
  onClick?: (item?: any) => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  'aria-label'?: string;
  title?: string;
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  iconName?: string;
  label?: string;
  buttonType?: 'button' | 'submit' | 'reset';
  item?: any;
}

const EditButton: React.FC<IEditButtonProps> = ({
  onClick,
  disabled = false,
  loading = false,
  className,
  'aria-label': ariaLabel,
  title,
  variant = 'icon',
  size = 'medium',
  iconName = 'Edit',
  label,
  buttonType = 'button',
  item
}) => {
  const handleClick = React.useCallback(async () => {
    if (onClick) {
      await onClick(item);
    }
  }, [onClick, item]);

  const getDefaultLabel = React.useCallback(() => {
    switch (variant) {
      case 'full':
        return 'Chỉnh sửa';
      case 'ghost':
        return 'Chỉnh sửa';
      case 'icon':
      default:
        return undefined;
    }
  }, [variant]);

  const getDefaultTitle = React.useCallback(() => {
    switch (variant) {
      case "icon":
        return "Sửa";
      case "explanation":
        return "Giải trình";
      default:
        return label || getDefaultLabel();
    }
  }, [variant, label, getDefaultLabel]);

  const buttonClassName = React.useMemo(() => {
    const classes = [styles.editButton];
    if (className) {
      classes.push(className);
    }
    return classes.join(' ');
  }, [className]);

  return (
    <ActionButton
      onClick={handleClick}
      disabled={disabled}
      loading={loading}
      className={buttonClassName}
      aria-label={ariaLabel || getDefaultTitle()}
      title={title || getDefaultTitle()}
      variant={variant}
      size={size}
      iconName={iconName}
      label={label || getDefaultLabel()}
      buttonType={buttonType}
    />
  );
};

export default React.memo(EditButton);