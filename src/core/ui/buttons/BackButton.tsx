import * as React from 'react';
import { Icon } from '@fluentui/react/lib/Icon';

import styles from './BackButton.module.scss';

export interface IBackButtonProps {
  label: string;
  onClick: () => void;
  iconName?: string;
  className?: string;
  type?: 'button' | 'submit' | 'reset';
}

const BackButton: React.FC<IBackButtonProps> = ({
  label,
  onClick,
  iconName = 'ChevronLeft',
  className,
  type = 'button'
}) => (
  <button
    type={type}
    onClick={onClick}
    className={[styles.backButton, className].filter(Boolean).join(' ')}
  >
    <Icon iconName={iconName} className={styles.icon} />
    <span>{label}</span>
  </button>
);

export default React.memo(BackButton);
