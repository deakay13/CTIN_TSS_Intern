import * as React from 'react';
import {
  SearchBox,
  Dropdown,
  IDropdownOption,
  PrimaryButton,
  DefaultButton,
  TextField,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
  TagPicker,
  ITag,
  IBasePickerSuggestionsProps,
  Pivot,
  PivotItem,
  CommandBar,
  ICommandBarItemProps,
  IconButton,
} from '@fluentui/react';
import { SupportTeamViewModel } from '../viewModels/SupportTeamViewModel';
import { RoutingSimulatorViewModel } from '../viewModels/RoutingSimulatorViewModel';
import { TeamScopeListPanel } from './TeamScopeListPanel';
import { RoutingSimulatorPanel } from './RoutingSimulatorPanel';
import { ISupportTeam } from '../../domain/models';
import { TEAM_REGIONS, TeamRegion } from '../../constants';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';

export interface ISupportTeamMasterDetailPanelProps {
  viewModel: SupportTeamViewModel;
}

const REGION_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả khu vực' },
  { key: TEAM_REGIONS.NORTH, text: 'Miền Bắc (North)' },
  { key: TEAM_REGIONS.CENTRAL, text: 'Miền Trung (Central)' },
  { key: TEAM_REGIONS.SOUTH, text: 'Miền Nam (South)' },
  { key: TEAM_REGIONS.ALL, text: 'Toàn quốc (All)' },
];

const FORM_REGION_OPTIONS: IDropdownOption[] = [
  { key: TEAM_REGIONS.NORTH, text: 'Miền Bắc (North)' },
  { key: TEAM_REGIONS.CENTRAL, text: 'Miền Trung (Central)' },
  { key: TEAM_REGIONS.SOUTH, text: 'Miền Nam (South)' },
  { key: TEAM_REGIONS.ALL, text: 'Toàn quốc (All)' },
];

const STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả trạng thái' },
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

const FORM_STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

const pickerSuggestionsProps: IBasePickerSuggestionsProps = {
  suggestionsHeaderText: 'Gợi ý nhân sự TSS',
  noResultsFoundText: 'Không tìm thấy nhân sự phù hợp',
};

export const SupportTeamMasterDetailPanel: React.FC<ISupportTeamMasterDetailPanelProps> = ({
  viewModel,
}) => {
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [isSimulatorOpen, setIsSimulatorOpen] = React.useState<boolean>(false);

  const simulatorViewModel = React.useMemo(
    () => new RoutingSimulatorViewModel(viewModel.routingService),
    [viewModel.routingService]
  );

  const auditVM = React.useMemo(() => {
    const auditRepo = new MockAuditRepository();
    const auditService = new AuditService(auditRepo);
    return new AuditHistoryViewModel(auditService);
  }, []);

  React.useEffect(() => {
    void viewModel.loadData().then(() => forceUpdate());
  }, [viewModel]);

  const allEmployeeTags: ITag[] = React.useMemo(() => {
    return viewModel.availableEmployees.map((e) => ({
      key: e.employeeId,
      name: `${e.displayName} (${e.employeeId})`,
    }));
  }, [viewModel.availableEmployees]);

  const handleSelectTeam = async (teamId: string) => {
    await viewModel.selectTeam(teamId);
    forceUpdate();
  };

  const handleCreateNew = () => {
    viewModel.createNewTeam();
    forceUpdate();
  };

  const handleSearchChange = (_: unknown, newValue?: string) => {
    viewModel.setSearchQuery(newValue || '');
    forceUpdate();
  };

  const handleRegionFilterChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setRegionFilter(String(option.key));
      forceUpdate();
    }
  };

  const handleStatusFilterChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setStatusFilter(String(option.key));
      forceUpdate();
    }
  };

  const handleDeactivate = async (e: React.MouseEvent<any>, teamId: string) => {
    e.stopPropagation();
    await viewModel.deactivateTeam(teamId);
    forceUpdate();
  };

  const handleSave = async () => {
    const success = await viewModel.saveTeam();
    forceUpdate();
  };

  const handleCancel = async () => {
    if (viewModel.selectedTeamId) {
      await viewModel.selectTeam(viewModel.selectedTeamId);
    } else {
      await viewModel.selectTeam(null);
    }
    forceUpdate();
  };

  const onResolveEmployeeTags = (filterText: string, currentTags?: ITag[]): ITag[] => {
    if (!filterText) return [];
    const selectedKeys = new Set((currentTags || []).map((t) => t.key));
    return allEmployeeTags.filter(
      (tag) => !selectedKeys.has(tag.key) && tag.name.toLowerCase().includes(filterText.toLowerCase())
    );
  };

  const leaderOptions: IDropdownOption[] = viewModel.availableEmployees
    .filter((e) => e.status === 'Active')
    .map((e) => ({
      key: e.employeeId,
      text: `${e.displayName} (${e.employeeId}) - ${e.jobTitle || 'TSS'}`,
    }));

  const selectedMemberTags: ITag[] = (viewModel.formData.memberIds || [])
    .map((id) => allEmployeeTags.find((t) => t.key === id))
    .filter((t): t is ITag => t !== undefined);

  const selectedBackupTags: ITag[] = (viewModel.formData.backupIds || [])
    .map((id) => allEmployeeTags.find((t) => t.key === id))
    .filter((t): t is ITag => t !== undefined);

  return (
    <div className="support-team-container" style={{ display: 'flex', gap: '20px', width: '100%', minHeight: '600px' }}>
      <style>{`
        @media (max-width: 768px) {
          .support-team-container {
            flex-direction: column !important;
          }
          .support-team-master {
            width: 100% !important;
          }
          .support-team-detail {
            width: 100% !important;
          }
        }
        @media (min-width: 769px) and (max-width: 1024px) {
          .support-team-master {
            flex: 4 !important;
            width: auto !important;
          }
          .support-team-detail {
            flex: 6 !important;
            width: auto !important;
          }
        }
        @media (min-width: 1025px) {
          .support-team-master {
            width: 360px !important;
            flex-shrink: 0 !important;
          }
          .support-team-detail {
            flex: 1 !important;
          }
        }
      `}</style>

      {/* LEFT MASTER LIST */}
      <div
        className="support-team-master"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          padding: '16px',
          border: '1px solid #edebe9',
          borderRadius: '4px',
          backgroundColor: '#faf9f8',
        }}
      >
        <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Nhóm Hỗ trợ</h3>
          <Stack horizontal tokens={{ childrenGap: 8 }}>
            <DefaultButton
              text="⚡ Mô phỏng Gợi ý Team"
              iconProps={{ iconName: 'LightningBolt' }}
              onClick={() => setIsSimulatorOpen(true)}
              styles={{ root: { height: '32px', fontSize: '12px' } }}
            />
            <PrimaryButton
              text="Tạo nhóm mới"
              iconProps={{ iconName: 'Add' }}
              onClick={handleCreateNew}
              styles={{ root: { height: '32px', fontSize: '12px' } }}
            />
          </Stack>
        </Stack>

        <SearchBox
          placeholder="Tìm nhóm hỗ trợ..."
          value={viewModel.searchQuery}
          onChange={handleSearchChange}
        />

        <Stack horizontal tokens={{ childrenGap: 8 }}>
          <Dropdown
            selectedKey={viewModel.regionFilter}
            options={REGION_OPTIONS}
            onChange={handleRegionFilterChange}
            styles={{ root: { flex: 1 } }}
          />
          <Dropdown
            selectedKey={viewModel.statusFilter}
            options={STATUS_OPTIONS}
            onChange={handleStatusFilterChange}
            styles={{ root: { flex: 1 } }}
          />
        </Stack>

        {viewModel.isLoading ? (
          <Spinner label="Đang tải danh sách nhóm..." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', maxHeight: '520px' }}>
            {viewModel.filteredTeams.length === 0 ? (
              <div style={{ color: '#605e5c', padding: '12px', textAlign: 'center', fontSize: '13px' }}>
                Không tìm thấy nhóm hỗ trợ nào.
              </div>
            ) : (
              viewModel.filteredTeams.map((team: ISupportTeam) => {
                const isSelected = team.id === viewModel.selectedTeamId;
                return (
                  <div
                    key={team.id}
                    onClick={() => handleSelectTeam(team.id)}
                    style={{
                      padding: '12px',
                      borderRadius: '4px',
                      border: isSelected ? '2px solid #0078d4' : '1px solid #e1dfdd',
                      backgroundColor: isSelected ? '#eff6fc' : '#ffffff',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                      <span style={{ fontWeight: 600, color: '#0078d4', fontSize: '13px' }}>
                        {team.teamCode}
                      </span>
                      <span
                        style={{
                          fontSize: '11px',
                          padding: '1px 6px',
                          borderRadius: '8px',
                          backgroundColor: team.status === 'Active' ? '#e6f4ea' : '#fce8e6',
                          color: team.status === 'Active' ? '#137333' : '#c5221f',
                          fontWeight: 600,
                        }}
                      >
                        {team.status}
                      </span>
                    </Stack>
                    <div style={{ fontWeight: 500, margin: '4px 0', fontSize: '14px', color: '#323130' }}>
                      {team.teamName}
                    </div>
                    <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                      <span style={{ fontSize: '12px', color: '#605e5c' }}>Khu vực: {team.region}</span>
                      {team.status === 'Active' && (
                        <DefaultButton
                          text="Vô hiệu hóa"
                          onClick={(e) => handleDeactivate(e, team.id)}
                          styles={{ root: { height: '24px', fontSize: '11px', padding: '0 6px' } }}
                        />
                      )}
                    </Stack>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* RIGHT DETAIL PANEL */}
      <div
        className="support-team-detail"
        style={{
          padding: '20px',
          border: '1px solid #edebe9',
          borderRadius: '4px',
          backgroundColor: '#ffffff',
        }}
      >
        {viewModel.errorMessage && (
          <MessageBar messageBarType={MessageBarType.error} style={{ marginBottom: '12px' }}>
            {viewModel.errorMessage}
          </MessageBar>
        )}

        {viewModel.successMessage && (
          <MessageBar messageBarType={MessageBarType.success} style={{ marginBottom: '12px' }}>
            {viewModel.successMessage}
          </MessageBar>
        )}

        {!viewModel.selectedTeam && !viewModel.isEditing ? (
          <div style={{ padding: '40px 0', textAlign: 'center', color: '#605e5c' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 500 }}>Vui lòng chọn 1 nhóm hỗ trợ hoặc nhấn "Tạo nhóm mới"</h3>
          </div>
        ) : (
          <Stack tokens={{ childrenGap: 16 }}>
            <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
                  {viewModel.selectedTeamId
                    ? viewModel.isEditing
                      ? `Chỉnh sửa: ${viewModel.selectedTeam?.teamName}`
                      : `Chi tiết: ${viewModel.selectedTeam?.teamName}`
                    : 'Tạo Nhóm Hỗ trợ Mới'}
                </h2>
                <IconButton
                  iconProps={{ iconName: 'History' }}
                  title="Xem lịch sử thay đổi"
                  ariaLabel="Xem lịch sử thay đổi"
                  disabled={!viewModel.selectedTeamId || !viewModel.selectedTeam}
                  onClick={async () => {
                    if (viewModel.selectedTeamId && viewModel.selectedTeam) {
                      const openPromise = auditVM.open(
                        'TSS_SupportTeams',
                        Number(viewModel.selectedTeamId),
                        viewModel.selectedTeam.teamName
                      );
                      forceUpdate();
                      await openPromise;
                      forceUpdate();
                    }
                  }}
                />
              </Stack>
              {viewModel.selectedTeamId && !viewModel.isEditing && (
                <PrimaryButton
                  text="Chỉnh sửa"
                  iconProps={{ iconName: 'Edit' }}
                  onClick={() => {
                    viewModel.isEditing = true;
                    forceUpdate();
                  }}
                />
              )}
            </Stack>

            <Pivot aria-label="Support Team Details">
              <PivotItem headerText="Thông tin chung">
                <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
                  <Stack horizontal tokens={{ childrenGap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <TextField
                        label="Mã Nhóm (Team Code)"
                        required
                        disabled={!viewModel.isEditing || !!viewModel.selectedTeamId}
                        value={viewModel.formData.teamCode}
                        onChange={(_, val) => {
                          viewModel.setFormData({ teamCode: val || '' });
                          forceUpdate();
                        }}
                      />
                    </div>
                    <div style={{ flex: 2 }}>
                      <TextField
                        label="Tên Nhóm Hỗ trợ"
                        required
                        disabled={!viewModel.isEditing}
                        value={viewModel.formData.teamName}
                        onChange={(_, val) => {
                          viewModel.setFormData({ teamName: val || '' });
                          forceUpdate();
                        }}
                      />
                    </div>
                  </Stack>

                  <Stack horizontal tokens={{ childrenGap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <Dropdown
                        label="Khu vực (Region)"
                        required
                        disabled={!viewModel.isEditing}
                        selectedKey={viewModel.formData.region}
                        options={FORM_REGION_OPTIONS}
                        onChange={(_, opt) => {
                          if (opt) {
                            viewModel.setFormData({ region: opt.key as TeamRegion });
                            forceUpdate();
                          }
                        }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <Dropdown
                        label="Trạng thái"
                        required
                        disabled={!viewModel.isEditing}
                        selectedKey={viewModel.formData.status}
                        options={FORM_STATUS_OPTIONS}
                        onChange={(_, opt) => {
                          if (opt) {
                            viewModel.setFormData({ status: opt.key as 'Active' | 'Inactive' });
                            forceUpdate();
                          }
                        }}
                      />
                    </div>
                  </Stack>

                  <TextField
                    label="Mô tả"
                    multiline
                    rows={2}
                    disabled={!viewModel.isEditing}
                    value={viewModel.formData.description || ''}
                    onChange={(_, val) => {
                      viewModel.setFormData({ description: val || '' });
                      forceUpdate();
                    }}
                  />

                  <Dropdown
                    label="Trưởng nhóm chính (Primary Leader)"
                    required
                    disabled={!viewModel.isEditing}
                    placeholder="Chọn nhân sự làm Trưởng nhóm..."
                    selectedKey={viewModel.formData.primaryLeaderId}
                    options={leaderOptions}
                    onChange={(_, opt) => {
                      if (opt) {
                        viewModel.setFormData({ primaryLeaderId: String(opt.key) });
                        forceUpdate();
                      }
                    }}
                  />

                  {viewModel.isEditing && (
                    <Stack horizontal tokens={{ childrenGap: 12 }} style={{ paddingTop: '12px' }}>
                      <PrimaryButton
                        text="Lưu thay đổi"
                        onClick={handleSave}
                        disabled={viewModel.isSaving}
                      />
                      <DefaultButton
                        text="Hủy bỏ"
                        onClick={handleCancel}
                        disabled={viewModel.isSaving}
                      />
                    </Stack>
                  )}
                </Stack>
              </PivotItem>

              <PivotItem headerText="Thành viên Team">
                <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
                  <div>
                    <label style={{ fontSize: '14px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                      Thành viên chính (Members)
                    </label>
                    {viewModel.isEditing ? (
                      <TagPicker
                        onResolveSuggestions={onResolveEmployeeTags}
                        selectedItems={selectedMemberTags}
                        onChange={(items) => {
                          const ids = (items || []).map((item) => String(item.key));
                          viewModel.setFormData({ memberIds: ids });
                          forceUpdate();
                        }}
                        pickerSuggestionsProps={pickerSuggestionsProps}
                      />
                    ) : (
                      <div style={{ fontSize: '14px', color: '#323130', padding: '6px 0' }}>
                        {selectedMemberTags.length > 0
                          ? selectedMemberTags.map((t) => t.name).join(', ')
                          : 'Chưa có thành viên nào.'}
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={{ fontSize: '14px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                      Thành viên dự phòng (Backups)
                    </label>
                    {viewModel.isEditing ? (
                      <TagPicker
                        onResolveSuggestions={onResolveEmployeeTags}
                        selectedItems={selectedBackupTags}
                        onChange={(items) => {
                          const ids = (items || []).map((item) => String(item.key));
                          viewModel.setFormData({ backupIds: ids });
                          forceUpdate();
                        }}
                        pickerSuggestionsProps={pickerSuggestionsProps}
                      />
                    ) : (
                      <div style={{ fontSize: '14px', color: '#323130', padding: '6px 0' }}>
                        {selectedBackupTags.length > 0
                          ? selectedBackupTags.map((t) => t.name).join(', ')
                          : 'Chưa có thành viên dự phòng nào.'}
                      </div>
                    )}
                  </div>

                  {viewModel.isEditing && (
                    <Stack horizontal tokens={{ childrenGap: 12 }} style={{ paddingTop: '12px' }}>
                      <PrimaryButton
                        text="Lưu thay đổi"
                        onClick={handleSave}
                        disabled={viewModel.isSaving}
                      />
                      <DefaultButton
                        text="Hủy bỏ"
                        onClick={handleCancel}
                        disabled={viewModel.isSaving}
                      />
                    </Stack>
                  )}
                </Stack>
              </PivotItem>

              {viewModel.selectedTeam && (
                <PivotItem headerText="Routing Scopes">
                  <div style={{ paddingTop: '12px' }}>
                    <TeamScopeListPanel
                      teamId={viewModel.selectedTeam.id}
                      teamCode={viewModel.selectedTeam.teamCode}
                      scopes={viewModel.currentTeamScopes}
                      onAddScope={async (scope) => {
                        await viewModel.addTeamScope(scope);
                        forceUpdate();
                      }}
                      onDeleteScope={async (scopeId) => {
                        await viewModel.deleteTeamScope(scopeId);
                        forceUpdate();
                      }}
                    />
                  </div>
                </PivotItem>
              )}
            </Pivot>
          </Stack>
        )}
      </div>

      <RoutingSimulatorPanel
        isOpen={isSimulatorOpen}
        onDismiss={() => setIsSimulatorOpen(false)}
        viewModel={simulatorViewModel}
      />

      <AuditHistoryPanel
        state={auditVM}
        onDismiss={() => {
          auditVM.close();
          forceUpdate();
        }}
      />
    </div>
  );
};

export default SupportTeamMasterDetailPanel;
