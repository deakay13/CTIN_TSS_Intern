import * as React from 'react';
import { Icon } from '@fluentui/react/lib/Icon';

export interface IListEmptyStateProps {
  iconName?: string;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

const containerStyle: React.CSSProperties = {
  border: '1px dashed #d1d5db',
  borderRadius: 12,
  padding: '32px 24px',
  background: '#f9fafb',
  textAlign: 'center',
  color: '#4b5563'
};

const iconWrapperStyle: React.CSSProperties = {
  fontSize: 32,
  marginBottom: 12,
  color: '#2563eb'
};

const titleStyle: React.CSSProperties = {
  fontSize: 18,
  fontWeight: 600,
  marginBottom: 8
};

const descriptionStyle: React.CSSProperties = {
  fontSize: 14,
  maxWidth: 480,
  margin: '0 auto 16px',
  lineHeight: 1.6
};

const ListEmptyState: React.FC<IListEmptyStateProps> = ({
  iconName = 'Info',
  title = 'Không có dữ liệu',
  description = 'Hiện tại chưa có dữ liệu phù hợp với điều kiện lọc của bạn.',
  action,
  className
}) => {
  const combinedClassName = React.useMemo(() => {
    return [className].filter(Boolean).join(' ');
  }, [className]);

  return (
    <div className={combinedClassName} style={containerStyle}>
      <div style={iconWrapperStyle} aria-hidden="true">
        <Icon iconName={iconName} />
      </div>
      <div style={titleStyle}>{title}</div>
      {description && <p style={descriptionStyle}>{description}</p>}
      {action}
    </div>
  );
};

export default React.memo(ListEmptyState);
