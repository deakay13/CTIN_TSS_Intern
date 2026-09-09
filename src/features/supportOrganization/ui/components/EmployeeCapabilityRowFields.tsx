import * as React from 'react';
import { Dropdown, Stack } from '@fluentui/react';
import { useIsMobile } from '@core/hooks';
import type { EmployeeCapabilityLevel, IEmployeeCapabilitySnapshot } from '../../domain/models/EmployeeCapability';

export interface ICapabilityFormRow {
  readonly id: number;
  readonly domainId?: number;
  readonly specializationId?: number;
  readonly technologyId?: number;
  readonly maxSupportLevel: EmployeeCapabilityLevel;
}
export type ICapabilityRowErrors = Partial<Record<'domain' | 'specialization' | 'technology', string>>;
export const CAPABILITY_DROPDOWN_STYLES = {
  root: { width: '100%', minWidth: 0 },
  title: { borderRadius: 6, borderColor: '#cbd5e1', backgroundColor: '#ffffff', fontSize: 13 },
  dropdownOptionText: { fontSize: 13 },
};

export const EmployeeCapabilityRowFields: React.FC<{
  row: ICapabilityFormRow;
  snapshot: IEmployeeCapabilitySnapshot;
  disabled: boolean;
  errors: ICapabilityRowErrors;
  onChange(patch: Partial<Omit<ICapabilityFormRow, 'id'>>): void;
}> = ({ row, snapshot, disabled, errors, onChange }) => {
  const isMobile = useIsMobile();
  const domains = snapshot.domains.filter((item) => item.isActive || (disabled && item.id === row.domainId));
  const specializations = snapshot.specializations.filter((item) => item.domainId === row.domainId
    && (item.isActive || (disabled && item.id === row.specializationId)));
  const technologies = (snapshot.technologies || []).filter((item) => item.specializationId === row.specializationId
    && (item.isActive || (disabled && item.id === row.technologyId)));
  return <Stack tokens={{ childrenGap: 10 }}>
    <Dropdown label="Lĩnh vực" required disabled={disabled} selectedKey={row.domainId ?? null}
      placeholder="Chọn lĩnh vực" errorMessage={errors.domain} styles={CAPABILITY_DROPDOWN_STYLES}
      options={domains.map((item) => ({ key: item.id, text: item.title }))}
      onChange={(_, option) => {
        const domainId = option ? Number(option.key) : undefined;
        if (domainId !== row.domainId) onChange({ domainId, specializationId: undefined, technologyId: undefined });
      }} />
    <div data-testid="capability-detail-fields" style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
      <Dropdown label="Chuyên môn (tùy chọn)" disabled={disabled || !row.domainId}
        selectedKey={row.specializationId ?? ''} placeholder="Chưa khai báo" errorMessage={errors.specialization}
        styles={CAPABILITY_DROPDOWN_STYLES} calloutProps={{ calloutMaxHeight: 280 }}
        options={[{ key: '', text: 'Chưa khai báo' }, ...specializations.map((item) => ({ key: item.id, text: `${item.code} — ${item.title}` }))]}
        onChange={(_, option) => {
          const specializationId = option?.key ? Number(option.key) : undefined;
          if (specializationId !== row.specializationId) onChange({ specializationId, technologyId: undefined });
        }} />
      <div style={{ minWidth: 0 }}>
        <Dropdown label="Công nghệ (tùy chọn)" disabled={disabled || !row.specializationId}
          selectedKey={row.technologyId ?? ''} placeholder="Chưa khai báo" errorMessage={errors.technology}
          styles={CAPABILITY_DROPDOWN_STYLES} calloutProps={{ calloutMaxHeight: 280 }}
          options={[{ key: '', text: 'Chưa khai báo' }, ...technologies.map((item) => ({ key: item.id, text: `${item.code} — ${item.title}` }))]}
          onChange={(_, option) => onChange({ technologyId: option?.key ? Number(option.key) : undefined })} />
        {!row.specializationId && <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>Chọn chuyên môn trước để khai báo công nghệ.</div>}
      </div>
    </div>
    {!row.specializationId && row.domainId && <div style={{ fontSize: 12, color: '#475569' }}>Năng lực cấp Lĩnh vực · Chưa khai báo Chuyên môn.</div>}
  </Stack>;
};
