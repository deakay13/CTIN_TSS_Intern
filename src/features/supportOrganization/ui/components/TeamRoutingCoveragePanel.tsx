import * as React from 'react';
import { Icon, MessageBar, MessageBarType, Spinner, SpinnerSize, Stack, Text } from '@fluentui/react';
import type { ITeamRoutingCoverage } from '../../domain/models/TeamRoutingProfile';
import { formatTeamRegionText } from '../../constants';

export interface ITeamRoutingCoveragePanelProps {
  readonly coverage?: ITeamRoutingCoverage;
  readonly isLoading?: boolean;
  readonly errorMessage?: string;
}

/** Read-only capability-derived coverage. It intentionally does not render Domain. */
export const TeamRoutingCoveragePanel: React.FC<ITeamRoutingCoveragePanelProps> = ({
  coverage,
  isLoading = false,
  errorMessage,
}) => {
  return (
    <section
      aria-label="Phạm vi hiệu lực từ ma trận năng lực"
      style={{
        border: '1px solid #bfdbfe',
        borderRadius: '8px',
        background: 'linear-gradient(135deg, #f8fbff 0%, #ffffff 100%)',
        padding: '16px',
      }}
    >
      <style>{`
        .team-routing-coverage-grid {
          display: grid;
          grid-template-columns: minmax(150px, 0.7fr) minmax(260px, 1.3fr);
          gap: 14px 20px;
          align-items: start;
        }
        .team-routing-coverage-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        @media (max-width: 1024px) {
          .team-routing-coverage-grid { grid-template-columns: 1fr; gap: 10px; }
        }
        @media (max-width: 768px) {
          .team-routing-coverage-grid { display: block; }
          .team-routing-coverage-grid > div { margin-bottom: 12px; }
        }
      `}</style>

      <Stack tokens={{ childrenGap: 4 }} style={{ marginBottom: '14px' }}>
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
          <Icon iconName="AzureKeyVault" aria-hidden="true" style={{ color: '#0369a1', fontSize: '16px' }} />
          <Text variant="mediumPlus" styles={{ root: { color: '#1e3a8a', fontWeight: 600 } }}>
            Phạm vi hiệu lực từ ma trận năng lực
          </Text>
        </Stack>
        <Text styles={{ root: { color: '#475569', fontSize: '12px', lineHeight: 1.5 } }}>
          Hệ thống tự suy ra phạm vi nhận Ticket từ Chuyên môn và Dự án của thành viên đang hoạt động.
        </Text>
      </Stack>

      {isLoading && (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} role="status" aria-live="polite">
          <Spinner size={SpinnerSize.small} />
          <Text>Đang tải ma trận năng lực...</Text>
        </Stack>
      )}

      {!isLoading && errorMessage && (
        <MessageBar messageBarType={MessageBarType.warning}>
          Chưa thể xác định phạm vi hiệu lực: {errorMessage}
        </MessageBar>
      )}

      {!isLoading && !errorMessage && coverage && (
        <div className="team-routing-coverage-grid">
          <div>
            <Text variant="smallPlus" styles={{ root: { color: '#64748b', fontWeight: 600 } }}>
              Khu vực
            </Text>
            <Text block styles={{ root: { color: '#0f172a', fontWeight: 600, marginTop: 4 } }}>
              {formatTeamRegionText(coverage.region)}
            </Text>
            <Text block styles={{ root: { color: '#64748b', fontSize: '12px', marginTop: 6 } }}>
              {coverage.activeMemberCount} thành viên · {coverage.activeCapabilityCount} năng lực đang hiệu lực
            </Text>
          </div>

          <div>
            <Text variant="smallPlus" styles={{ root: { color: '#64748b', fontWeight: 600 } }}>
              Chuyên môn đang nhận
            </Text>
            {coverage.specializations.length > 0 ? (
              <Stack tokens={{ childrenGap: 8 }} style={{ marginTop: 6 }}>
                {coverage.specializations.map((specialization) => (
                  <div key={`${specialization.domainId}:${specialization.id}`}>
                    <div className="team-routing-coverage-chips">
                      <span
                        style={{
                          border: '1px solid #bfdbfe',
                          borderRadius: '999px',
                          backgroundColor: '#eff6ff',
                          color: '#1d4ed8',
                          padding: '4px 9px',
                          fontSize: '12px',
                          fontWeight: 600,
                        }}
                      >
                        {specialization.code} · {specialization.name}
                      </span>
                      <span style={{ color: '#64748b', fontSize: '11px', alignSelf: 'center' }}>
                        {specialization.memberCount} thành viên · {specialization.appliesToAllProjects
                          ? 'Tất cả dự án'
                          : specialization.projects.length > 0
                            ? `Dự án: ${specialization.projects.map((project) => project.code).join(', ')}`
                            : 'Chưa giới hạn dự án'}
                      </span>
                    </div>
                  </div>
                ))}
              </Stack>
            ) : (
              <Text block styles={{ root: { color: '#92400e', fontSize: '12px', marginTop: 6 } }}>
                Chưa có Chuyên môn đang hiệu lực phù hợp với Khu vực của nhóm.
              </Text>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default TeamRoutingCoveragePanel;
