import * as React from 'react';
import { Icon } from '@fluentui/react/lib/Icon';

import styles from './Pager.module.scss';

export interface IPagerProps {
  currentPage: number;
  totalPages: number;
  onPrevious: () => void;
  onNext: () => void;
  canPrevious?: boolean;
  canNext?: boolean;
  className?: string;
  previousAriaLabel?: string;
  nextAriaLabel?: string;
  labelBuilder?: (current: number, total: number) => string;
}

const Pager: React.FC<IPagerProps> = ({
  currentPage,
  totalPages,
  onPrevious,
  onNext,
  canPrevious,
  canNext,
  className,
  previousAriaLabel = 'Trang trước',
  nextAriaLabel = 'Trang sau',
  labelBuilder
}) => {
  const total = totalPages > 0 ? totalPages : 1;
  const isPrevEnabled = canPrevious ?? currentPage > 1;
  const isNextEnabled = canNext ?? currentPage < total;

  const label = labelBuilder ? labelBuilder(currentPage, total) : `Trang ${currentPage}`;

  return (
    <div className={[styles.pager, className].filter(Boolean).join(' ')}>
      <button
        type="button"
        className={styles.button}
        onClick={onPrevious}
        disabled={!isPrevEnabled}
        aria-label={previousAriaLabel}
      >
        <Icon iconName="ChevronLeft" />
      </button>
      <span className={styles.info}>{label}</span>
      <button
        type="button"
        className={styles.button}
        onClick={onNext}
        disabled={!isNextEnabled}
        aria-label={nextAriaLabel}
      >
        <Icon iconName="ChevronRight" />
      </button>
    </div>
  );
};

export default React.memo(Pager);
