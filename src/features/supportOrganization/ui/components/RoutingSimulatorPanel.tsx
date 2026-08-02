import * as React from 'react';
import {
  Panel,
  PanelType,
  TextField,
  Dropdown,
  IDropdownOption,
  PrimaryButton,
  DefaultButton,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
  DetailsList,
  DetailsListLayoutMode,
  SelectionMode,
  IColumn,
  IconButton,
  Icon,
} from '@fluentui/react';
import { RoutingSimulatorViewModel } from '../viewModels/RoutingSimulatorViewModel';
import { ITeamMatchScore } from '../../domain/models/RoutingContext';
import { TEAM_REGIONS } from '../../constants';

export interface IRoutingSimulatorPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  viewModel: RoutingSimulatorViewModel;
}

const REGION_OPTIONS: IDropdownOption[] = [
  { key: '', text: '-- Tất cả / Không chọn --' },
  { key: TEAM_REGIONS.NORTH, text: 'Miền Bắc' },
  { key: TEAM_REGIONS.CENTRAL, text: 'Miền Trung' },
  { key: TEAM_REGIONS.SOUTH, text: 'Miền Nam' },
  { key: TEAM_REGIONS.ALL, text: 'Toàn quốc' },
];

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    boxShadow: '0 2px 4px rgba(0, 120, 212, 0.2)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        boxShadow: '0 4px 8px rgba(0, 120, 212, 0.3)',
      },
    },
  },
};

const CANCEL_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    borderColor: '#d1d5db',
    color: '#374151',
    fontWeight: 500 as const,
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        backgroundColor: '#f3f4f6',
        borderColor: '#9ca3af',
        color: '#111827',
      },
    },
  },
};

const FORM_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    height: '36px',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#9ca3af',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
      '::after': {
        borderRadius: '6px',
        borderWidth: '2px',
      },
    },
  },
  field: {
    fontSize: '13px',
    color: '#1f2937',
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: '13px',
        fontWeight: '600' as const,
        color: '#374151',
      },
    },
  },
};

const FORM_DROPDOWN_STYLES = {
  root: {
    width: '100%',
  },
  title: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    height: '36px',
    lineHeight: '34px',
    backgroundColor: '#ffffff',
    fontSize: '13px',
    color: '#374151',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
    },
  },
  caretDownWrapper: {
    height: '34px',
    lineHeight: '34px',
    color: '#6b7280',
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: '13px',
        fontWeight: '600' as const,
        color: '#374151',
      },
    },
  },
  dropdownOptionText: {
    fontSize: '13px',
  },
};

export const RoutingSimulatorPanel: React.FC<IRoutingSimulatorPanelProps> = ({
  isOpen,
  onDismiss,
  viewModel,
}) => {
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [isMaximized, setIsMaximized] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    let isDisposed = false;
    void (async () => {
      const loadPresets = viewModel.loadPresets();
      forceUpdate();
      await loadPresets;
      if (!isDisposed) {
        forceUpdate();
      }
    })();

    return () => {
      isDisposed = true;
    };
  }, [isOpen, viewModel]);

  const handleRunSimulation = async () => {
    await viewModel.runSimulation();
    forceUpdate();
  };

  const handleReset = () => {
    viewModel.resetContext();
    forceUpdate();
  };

  const rankedColumns: IColumn[] = [
    {
      key: 'rank',
      name: 'Thứ hạng',
      fieldName: 'rank',
      minWidth: 60,
      maxWidth: 70,
      onRender: (_item: ITeamMatchScore, index?: number) => (
        <span style={{ fontWeight: 600 }}>#{(index ?? 0) + 1}</span>
      ),
    },
    {
      key: 'teamCode',
      name: 'Mã Team',
      fieldName: 'teamCode',
      minWidth: 80,
      maxWidth: 100,
      onRender: (item: ITeamMatchScore) => (
        <span style={{ fontWeight: 600, color: '#0078d4' }}>{item.teamCode}</span>
      ),
    },
    {
      key: 'teamName',
      name: 'Tên Team',
      fieldName: 'teamName',
      minWidth: 100,
      maxWidth: 160,
    },
    {
      key: 'totalScore',
      name: 'Tổng điểm',
      fieldName: 'totalScore',
      minWidth: 70,
      maxWidth: 90,
      onRender: (item: ITeamMatchScore) => (
        <span style={{ fontWeight: 600, color: '#107c41' }}>{item.totalScore}</span>
      ),
    },
    {
      key: 'highestPriority',
      name: 'Ưu tiên cao nhất',
      fieldName: 'highestPriority',
      minWidth: 100,
      maxWidth: 120,
    },
    {
      key: 'matchReasons',
      name: 'Lý do khớp',
      fieldName: 'matchReasons',
      minWidth: 140,
      onRender: (item: ITeamMatchScore) => (
        <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px' }}>
          {item.matchReasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      ),
    },
  ];

  const suggestedTeam = viewModel.result?.suggestedTeam;
  const isConflict = viewModel.result?.isConflict || false;
  const requiresManualDispatch = viewModel.result?.requiresManualDispatch || false;

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={PanelType.custom}
      customWidth={isMaximized ? '96vw' : '540px'}
      className="routing-simulator-panel"
      isBlocking={false}
      hasCloseButton={false}
      onRenderHeader={() => (
        <Stack
          horizontal
          horizontalAlign="space-between"
          verticalAlign="center"
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
          }}
        >
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#eff6fc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0078d4',
              }}
            >
              <Icon iconName="BranchMerge" style={{ fontSize: '18px' }} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                Mô phỏng Gợi ý Team
              </h2>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Ngữ cảnh nhập thủ công; không đọc, phân công hay cập nhật Ticket.
              </span>
            </div>
          </Stack>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <IconButton
              iconProps={{ iconName: isMaximized ? 'BackToWindow' : 'FullWidth' }}
              title={isMaximized ? 'Thu nhỏ Panel' : 'Phóng to Panel'}
              ariaLabel={isMaximized ? 'Thu nhỏ Panel' : 'Phóng to Panel'}
              onClick={() => setIsMaximized(!isMaximized)}
              styles={{
                root: { color: '#0078d4', borderRadius: '6px', backgroundColor: '#f1f5f9' },
                rootHovered: { backgroundColor: '#e2e8f0', color: '#106ebe' },
              }}
            />
            <IconButton
              iconProps={{ iconName: 'Cancel' }}
              title="Đóng Panel"
              ariaLabel="Đóng"
              onClick={onDismiss}
              styles={{
                root: { color: '#64748b', borderRadius: '6px' },
                rootHovered: { backgroundColor: '#f1f5f9', color: '#0f172a' },
              }}
            />
          </Stack>
        </Stack>
      )}
    >
      <style>{`
        .routing-simulator-panel .ms-Panel-main {
          width: ${isMaximized ? '96vw !important' : '540px !important'};
        }
        @media (max-width: 768px) {
          .routing-simulator-panel .ms-Panel-main {
            width: 100% !important;
          }
        }
        @media (min-width: 1025px) {
          .routing-simulator-panel .ms-Panel-main {
            width: ${isMaximized ? '96vw !important' : '540px !important'};
          }
        }
        /* Custom Modern Sleek Scrollbar */
        .routing-simulator-panel *::-webkit-scrollbar {
          height: 6px !important;
          width: 6px !important;
        }
        .routing-simulator-panel *::-webkit-scrollbar-track {
          background: #f8fafc !important;
          border-radius: 4px !important;
        }
        .routing-simulator-panel *::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
        }
        .routing-simulator-panel *::-webkit-scrollbar-thumb:hover {
          background: #94a3b8 !important;
        }
      `}</style>

      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
        <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#323130' }}>
          Thiết lập ngữ cảnh Ticket (Ticket Routing Context)
        </h4>

        <Stack tokens={{ childrenGap: 10 }}>
          <Dropdown
            label="Mẫu kiểm thử nhanh"
            placeholder="Chọn Routing Scope đang active hoặc mẫu hệ thống"
            selectedKey={viewModel.selectedPresetKey}
            options={viewModel.presets.map(preset => ({
              key: preset.key,
              text: preset.text,
            }))}
            styles={FORM_DROPDOWN_STYLES}
            onChange={(_, option) => {
              if (!option?.key) {
                return;
              }
              viewModel.applyPreset(String(option.key));
              forceUpdate();
            }}
          />

          {viewModel.isPresetLoading && (
            <Spinner label="Đang tải mẫu kiểm thử..." size={SpinnerSize.small} />
          )}

          {viewModel.presetErrorMessage && (
            <MessageBar messageBarType={MessageBarType.error}>
              {viewModel.presetErrorMessage}
            </MessageBar>
          )}

          <TextField
            label="Mã dự án (Project Key)"
            placeholder="Ví dụ: PROJ-CRM"
            value={viewModel.context.projectKey || ''}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => {
              viewModel.setContext({ projectKey: val || undefined });
              forceUpdate();
            }}
          />

          <TextField
            label="Mã khách hàng (Customer Key)"
            placeholder="Ví dụ: CUST-EVN"
            value={viewModel.context.customerKey || ''}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => {
              viewModel.setContext({ customerKey: val || undefined });
              forceUpdate();
            }}
          />

          <TextField
            label="Công nghệ (Technology Key)"
            placeholder="Ví dụ: TECH-ORACLE"
            value={viewModel.context.technologyKey || ''}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => {
              viewModel.setContext({ technologyKey: val || undefined });
              forceUpdate();
            }}
          />

          <Dropdown
            label="Khu vực"
            selectedKey={viewModel.context.region || ''}
            options={REGION_OPTIONS}
            styles={FORM_DROPDOWN_STYLES}
            onChange={(_, opt) => {
              const keyVal = opt?.key ? String(opt.key) : undefined;
              viewModel.setContext({ region: keyVal });
              forceUpdate();
            }}
          />

          <TextField
            label="Mức SLA (SLA Key)"
            placeholder="Ví dụ: SLA-24H"
            value={viewModel.context.slaKey || ''}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => {
              viewModel.setContext({ slaKey: val || undefined });
              forceUpdate();
            }}
          />

          <TextField
            label="Mức độ sự cố (Severity)"
            placeholder="Ví dụ: Critical / High / Medium / Low"
            value={viewModel.context.severity || ''}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => {
              viewModel.setContext({ severity: val || undefined });
              forceUpdate();
            }}
          />
        </Stack>

        <Stack horizontal tokens={{ childrenGap: 10 }} style={{ paddingTop: '8px' }}>
          <PrimaryButton
            text="Chạy mô phỏng Routing"
            iconProps={{ iconName: 'Play' }}
            onClick={handleRunSimulation}
            disabled={viewModel.isLoading}
            styles={PRIMARY_BUTTON_STYLES}
          />
          <DefaultButton
            text="Làm mới"
            iconProps={{ iconName: 'Refresh' }}
            onClick={handleReset}
            disabled={viewModel.isLoading}
            styles={CANCEL_BUTTON_STYLES}
          />
        </Stack>

        {viewModel.isLoading && (
          <Spinner label="Đang tính toán mô phỏng gợi ý team..." size={SpinnerSize.medium} />
        )}

        {viewModel.errorMessage && (
          <MessageBar messageBarType={MessageBarType.error}>
            {viewModel.errorMessage}
          </MessageBar>
        )}

        {viewModel.result && (
          <Stack tokens={{ childrenGap: 16 }} style={{ marginTop: '12px' }}>
            {/* Warning MessageBar for Conflict / Manual Dispatch */}
            {(isConflict || requiresManualDispatch) && (
              <MessageBar messageBarType={MessageBarType.warning}>
                {viewModel.result.conflictReason ||
                  '⚠️ Phát hiện xung đột hoặc bằng điểm giữa các đội. Cần phân công thủ công (Manual Dispatch).'}
              </MessageBar>
            )}

            {/* Suggested Team Card */}
            {suggestedTeam ? (
              <div
                style={{
                  padding: '16px',
                  borderRadius: '6px',
                  border: '2px solid #0078d4',
                  backgroundColor: '#eff6fc',
                }}
              >
                <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#0078d4', textTransform: 'uppercase' }}>
                    🏆 Team được gợi ý chính
                  </span>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      backgroundColor: '#107c41',
                      color: '#ffffff',
                      padding: '2px 8px',
                      borderRadius: '12px',
                    }}
                  >
                    Tổng điểm: {suggestedTeam.totalScore}
                  </span>
                </Stack>

                <h3 style={{ margin: '8px 0 4px 0', fontSize: '16px', color: '#11100f' }}>
                  {suggestedTeam.teamName}{' '}
                  <span style={{ color: '#605e5c', fontSize: '14px', fontWeight: 400 }}>
                    ({suggestedTeam.teamCode})
                  </span>
                </h3>

                <div style={{ fontSize: '13px', color: '#323130', marginBottom: '8px' }}>
                  <strong>Độ ưu tiên cao nhất:</strong> {suggestedTeam.highestPriority}
                </div>

                <div style={{ marginTop: '8px' }}>
                  <strong style={{ fontSize: '13px', color: '#323130' }}>Lý do phù hợp (Match Reasons):</strong>
                  <ul style={{ margin: '4px 0 0 0', paddingLeft: '20px', fontSize: '13px', color: '#201f1e' }}>
                    {suggestedTeam.matchReasons.map((reason, idx) => (
                      <li
                        key={idx}
                        style={{
                          margin: '2px 0',
                          backgroundColor: '#ffffff',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          border: '1px solid #c8e6c9',
                          display: 'inline-block',
                          marginRight: '4px',
                        }}
                      >
                        ✅ {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div style={{ padding: '12px', textAlign: 'center', color: '#605e5c', backgroundColor: '#f3f2f1', borderRadius: '4px' }}>
                Không tìm thấy team phù hợp với cấu hình hiện tại.
              </div>
            )}

            {/* Ranked Teams List */}
            {viewModel.result.rankedTeams && viewModel.result.rankedTeams.length > 0 && (
              <Stack tokens={{ childrenGap: 8 }}>
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#323130' }}>
                  Danh sách Team xếp hạng ({viewModel.result.rankedTeams.length})
                </h4>
                <DetailsList
                  items={viewModel.result.rankedTeams}
                  columns={rankedColumns}
                  layoutMode={DetailsListLayoutMode.justified}
                  selectionMode={SelectionMode.none}
                  isHeaderVisible={true}
                />
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </Panel>
  );
};

export default RoutingSimulatorPanel;
