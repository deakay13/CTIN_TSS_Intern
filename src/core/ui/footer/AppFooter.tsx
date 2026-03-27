import * as React from 'react';

import styles from './AppFooter.module.scss';

export interface IAppFooterProps {
  variant?: 'default' | 'surface';
  className?: string;
}

const AppFooter: React.FC<IAppFooterProps> = ({ variant = 'default', className }) => {
  const classes = [styles.footer];
  if (variant === 'surface') {
    classes.push(styles.footerSurface);
  }
  if (className) {
    classes.push(className);
  }

  return (
    <footer className={classes.join(' ')}>
      © 2025 CTIN. All rights reserved. | Bản quyền thuộc CTIN.
    </footer>
  );
};

export default React.memo(AppFooter);
