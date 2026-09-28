import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { useTicketAssignmentSelectionVM, ITicketAssignmentStepProps } from '@features/tickets/viewmodels/useTicketAssignmentSelectionVM';
import type { ITicketAssignmentCandidate } from '@features/tickets/contracts/ITicketDependencyGateways';

const network = { id: 11, value: 'NET', label: 'Mạng', domainValue: 'INFRA', domainLabel: 'Hạ tầng' };
const server = { ...network, id: 12, value: 'SYS', label: 'Máy chủ' };
const app = { id: 13, value: 'ERP', label: 'ERP', domainValue: 'APP', domainLabel: 'Ứng dụng' };
const candidates: ITicketAssignmentCandidate[] = [
  { teamId: 7, userId: 'NV1', userEmail: 'minh@example.com', userName: 'Nguyễn Văn Minh', specializations: [network, server] },
  { teamId: 8, userId: 'NV1', userEmail: 'minh@example.com', userName: 'Nguyễn Văn Minh', specializations: [network, server] },
  { teamId: 9, userId: 'NV2', userEmail: 'an@example.com', userName: 'Trần Văn An', specializations: [app] },
];
const taxonomy = { regions: [{ value: 'Miền Nam', label: 'Miền Nam' }],
  domains: [{ id: 1, value: 'INFRA', label: 'Hạ tầng' }, { id: 2, value: 'APP', label: 'Ứng dụng' }],
  specializations: [network, server, app], technologies: [
    { id: 101, value: 'CISCO', label: 'Cisco', specializationValue: 'NET', specializationLabel: 'Mạng', domainValue: 'INFRA', domainLabel: 'Hạ tầng' },
  ] };
let selection: ReturnType<typeof useTicketAssignmentSelectionVM>;
const Harness: React.FC<{ options: ITicketAssignmentStepProps }> = ({ options }) => {
  selection = useTicketAssignmentSelectionVM(options); return null;
};
const makeOptions = (outOfScope = true): ITicketAssignmentStepProps => ({
  ticket: { id: 42, status: 'Triage', scopeStatus: outOfScope ? 'OutOfScope' : 'InScope',
    scopeResolutionState: outOfScope ? 'OutOfScope' : 'Matched' } as any,
  availableTeams: [7, 8, 9].map((id) => ({ value: String(id), label: `Nhóm ${id}` })),
  routingContext: { region: 'Miền Nam' },
  routingAdapter: {
    loadAssignmentCandidates: jest.fn().mockResolvedValue(candidates),
    loadRoutingTaxonomy: jest.fn().mockResolvedValue(taxonomy),
    suggestTeam: jest.fn().mockResolvedValue({ rankedTeams: [], requiresManualDispatch: true, isConflict: false }),
  } as any,
  catalogAdapter: { loadTeamMembers: jest.fn(async (id: number) => candidates.filter((c) => c.teamId === id)
    .map((c) => ({ ...c, userId: c.userEmail, isActive: true, activeTicketCount: 0 }))) } as any,
  onBackToTriage: jest.fn(), onSubmitAssignment: jest.fn(),
});
describe('assignment selection entry modes', () => {
  let renderer: ReactTestRenderer;
  afterEach(() => { if (renderer) act(() => renderer.unmount()); });
  const mount = async (options: ITicketAssignmentStepProps): Promise<void> => {
    await act(async () => { renderer = create(<Harness options={options} />); });
  };

  it('ends initial loading with no domain after taxonomy and candidates settle', async () => {
    const options = makeOptions(false);
    let finishTaxonomy!: (value: unknown) => void;
    let finishCandidates!: (value: unknown) => void;
    (options.routingAdapter!.loadRoutingTaxonomy as jest.Mock).mockReturnValue(new Promise((resolve) => { finishTaxonomy = resolve; }));
    (options.routingAdapter!.loadAssignmentCandidates as jest.Mock).mockReturnValue(new Promise((resolve) => { finishCandidates = resolve; }));
    await mount(options);
    expect(selection.isInitialLoading).toBe(true);
    await act(async () => { finishTaxonomy(taxonomy); });
    expect(selection.isInitialLoading).toBe(true);
    await act(async () => { finishCandidates([]); });
    expect(selection.isInitialLoading).toBe(false);
    expect(selection.routingSelection.domainKey).toBe('');
  });

  it('releases initial loading on failure so retry remains reachable', async () => {
    const options = makeOptions(false);
    (options.routingAdapter!.loadRoutingTaxonomy as jest.Mock).mockRejectedValue(new Error('Không thể tải danh mục'));
    (options.routingAdapter!.loadAssignmentCandidates as jest.Mock).mockReturnValue(new Promise(() => undefined));
    await mount(options);
    expect(selection.isInitialLoading).toBe(false);
    expect(selection.routingTaxonomy.error).toBeTruthy();
  });

  it('waits for initial recommendation and the assigned team member read', async () => {
    const options = makeOptions(false);
    options.routingContext.domainKey = 'INFRA';
    options.ticket.assignedTeamId = 7;
    let finishMembers!: (value: unknown) => void;
    let finishRecommendation!: (value: unknown) => void;
    (options.catalogAdapter!.loadTeamMembers as jest.Mock).mockReturnValue(new Promise((resolve) => { finishMembers = resolve; }));
    (options.routingAdapter!.suggestTeam as jest.Mock).mockReturnValue(new Promise((resolve) => { finishRecommendation = resolve; }));
    await mount(options);
    expect(selection.isInitialLoading).toBe(true);
    await act(async () => { finishRecommendation({ rankedTeams: [], requiresManualDispatch: true }); });
    expect(selection.isInitialLoading).toBe(true);
    await act(async () => { finishMembers([]); });
    expect(selection.isInitialLoading).toBe(false);
  });

  it('shows regions of the selected capability and preserves the nationwide source on submit', async () => {
    const options = makeOptions(false);
    options.routingContext = { region: 'Toàn quốc', domainKey: 'INFRA' };
    (options.routingAdapter!.loadAssignmentCandidates as jest.Mock).mockResolvedValue(candidates.map((candidate) => ({
      ...candidate, supportCapabilities: [
        { domainKey: 'INFRA', specializationKey: 'NET', region: 'Miền Nam' },
        { domainKey: 'INFRA', specializationKey: 'NET', region: 'Miền Nam' },
        { domainKey: 'INFRA', specializationKey: 'SYS', region: 'Miền Bắc' },
        { domainKey: 'APP', specializationKey: 'ERP', region: 'Miền Trung' },
      ],
    })));
    await mount(options);
    expect(selection.assigneeSupportRegionLabel).toBe('—');
    expect(selection.assigneeSupportRegionHint).toBe('Hiển thị sau khi chọn nhân viên');
    expect(selection.collaboratorPlaceholderHint).toBe('Hiển thị sau khi chọn nhóm phụ trách');
    await act(async () => selection.handleTeamChange('7'));
    expect(selection.collaboratorPlaceholderHint).toBeUndefined();
    act(() => selection.handleAssigneeChange('minh@example.com'));
    expect(selection.assigneeSupportRegionLabel).toBe('Miền Bắc, Miền Nam');
    expect(selection.assigneeSupportRegionHint).toBeUndefined();
    expect(selection.collaboratorEmptyMessage).toBe('Không có thành viên khả dụng khác trong nhóm.');
    await act(async () => selection.handleSpecializationChange('NET'));
    expect(selection.assigneeSupportRegionLabel).toBe('Miền Nam');
    expect(selection.effectiveRegionLabel).toBe('Toàn quốc');
    await act(async () => { await selection.vm.submitAssignment(); });
    expect(options.onSubmitAssignment).toHaveBeenCalledWith(expect.objectContaining({ routingRegion: 'Toàn quốc' }));
    await act(async () => selection.handleSpecializationChange('SYS'));
    expect(selection.assigneeSupportRegionLabel).toBe('Miền Bắc');
    act(() => selection.handleAssigneeChange(''));
    expect(selection.assigneeSupportRegionLabel).toBe('—');
    expect(selection.assigneeSupportRegionHint).toBe('Hiển thị sau khi chọn nhân viên');
  });

  it('refreshes recommendations for Technology and submits explicit clearing without reviving the source specialization', async () => {
    const options = makeOptions(false);
    options.routingContext = { region: 'Miền Nam', domainKey: 'INFRA', specializationKey: 'NET' };
    await mount(options);
    await act(async () => selection.handleTeamChange('7'));
    act(() => selection.handleAssigneeChange('minh@example.com'));
    await act(async () => selection.handleTechnologyChange('CISCO'));
    expect(options.routingAdapter!.suggestTeam).toHaveBeenLastCalledWith(expect.objectContaining({ technologyKey: 'CISCO' }));
    await act(async () => { await selection.vm.submitAssignment(); });
    expect(options.onSubmitAssignment).toHaveBeenLastCalledWith(expect.objectContaining({ routingTechnologyKey: 'CISCO' }));
    await act(async () => selection.handleSpecializationChange(''));
    expect(selection.routingSelection).toEqual({ domainKey: 'INFRA', specializationKey: '', technologyKey: '' });
    expect(selection.isAssignmentReady).toBe(true);
    await act(async () => { await selection.vm.submitAssignment(); });
    expect(options.onSubmitAssignment).toHaveBeenLastCalledWith(expect.objectContaining({ routingSpecializationKey: '', routingTechnologyKey: '' }));
    await act(async () => selection.handleDomainChange(''));
    expect(selection.isAssignmentReady).toBe(false);
    expect(selection.domainError).toBe('Vui lòng chọn lĩnh vực.');
  });

  it('blocks invalid optional keys and shows prerequisite feedback before a recommendation exists', async () => {
    await mount(makeOptions(false));
    expect(selection.recommendationTitle).toBe('Chọn lĩnh vực để tìm nhân sự phù hợp.');
    expect(selection.recommendationPrompt).toBe('Chọn lĩnh vực để xem nhóm và nhân viên phù hợp.');
    expect(selection.collaboratorEmptyMessage).toBe('Chọn nhóm phụ trách để xem người phối hợp.');
    expect(selection.showNoMatchingTeams).toBe(false);
    await act(async () => selection.handleDomainChange('INFRA'));
    expect(selection.recommendationPrompt).toBeUndefined();
    await act(async () => selection.handleSpecializationChange('UNKNOWN'));
    expect(selection.specializationError).toBeTruthy();
    expect(selection.isAssignmentReady).toBe(false);
  });

  it('supports employee → one of their teams → one of their skills without changing ticket scope', async () => {
    const options = makeOptions(); await mount(options);
    act(() => selection.handleModeChange('employee'));
    expect(selection.employeeOptions).toHaveLength(2);
    expect(selection.waitingForEmployee).toBe(true);
    expect(selection.showAssignmentDetails).toBe(false);
    expect(selection.showTeamDetails).toBe(false);
    act(() => selection.handleEmployeeChange('minh@example.com'));
    expect(selection.showAssignmentDetails).toBe(true);
    expect(selection.showTeamDetails).toBe(false);
    expect(selection.vm.values.assignedTeamId).toBe('');
    expect(selection.teamOptions.map((t) => t.value)).toEqual(['7', '8']);
    expect(selection.routingSpecializationOptions.map((s) => s.value)).toEqual(['NET', 'SYS']);
    expect(selection.routingSelection.specializationKey).toBe('');
    await act(async () => selection.handleTeamChange('8'));
    expect(selection.showTeamDetails).toBe(true);
    await act(async () => selection.handleSpecializationChange('NET'));
    expect(selection.routingSelection.domainKey).toBe('INFRA');
    expect(selection.vm.values.assignedTeamId).toBe('8');
    expect(selection.vm.values.primaryAssigneeId).toBe('minh@example.com');
    expect(selection.isAssignmentReady).toBe(true);
    await act(async () => { await selection.vm.submitAssignment(); });
    expect(options.onSubmitAssignment).toHaveBeenCalledWith(expect.objectContaining({
      assignedTeamId: '8', primaryAssigneeId: 'minh@example.com', routingDomainKey: 'INFRA', routingSpecializationKey: 'NET',
    }));
    expect(options.ticket.scopeStatus).toBe('OutOfScope');
  });

  it('filters Domain first and infers Domain from direct Specialization, with no cross-person match', async () => {
    await mount(makeOptions());
    act(() => selection.handleDomainChange('APP'));
    expect(selection.routingSpecializationOptions.map((s) => s.value)).toEqual(['ERP']);
    expect(selection.teamOptions.map((t) => t.value)).toEqual(['9']);
    act(() => selection.handleSpecializationChange('ERP'));
    act(() => selection.handleDomainChange('INFRA'));
    expect(selection.routingSelection.specializationKey).toBe('');
    act(() => selection.handleDomainChange(''));
    expect(selection.routingSpecializationOptions).toHaveLength(3);
    act(() => selection.handleSpecializationChange('SYS'));
    expect(selection.routingSelection.domainKey).toBe('INFRA');
    expect(selection.teamOptions.map((t) => t.value)).toEqual(['7', '8']);
  });

  it('blocks an incompatible retained employee when criteria change instead of assigning someone else', async () => {
    await mount(makeOptions());
    act(() => selection.handleModeChange('employee'));
    act(() => selection.handleEmployeeChange('minh@example.com'));
    await act(async () => selection.handleTeamChange('7'));
    act(() => selection.handleDomainChange('APP'));
    expect(selection.selectedEmployee).toBe('minh@example.com');
    expect(selection.selectionError).toBeTruthy();
    expect(selection.teamOptions).toEqual([]);
    expect(selection.isAssignmentReady).toBe(false);
  });

  it.each([true, false])('requires Domain and accepts Domain-only assignment (OutOfScope=%s)', async (outOfScope) => {
    const options = makeOptions(outOfScope); await mount(options);
    await act(async () => selection.handleDomainChange('INFRA'));
    await act(async () => selection.handleTeamChange('7'));
    act(() => selection.handleAssigneeChange('minh@example.com'));
    expect(selection.isAssignmentReady).toBe(true);
    await act(async () => { await selection.vm.submitAssignment(); });
    expect(options.onSubmitAssignment).toHaveBeenCalledWith(expect.objectContaining({
      routingDomainKey: 'INFRA', routingSpecializationKey: '', routingTechnologyKey: '',
    }));
  });

  it('does not keep a stale region candidate response or silently fallback on search failure; retry recovers', async () => {
    const options = makeOptions();
    let resolveOld!: (value: readonly ITicketAssignmentCandidate[]) => void;
    const read = jest.fn().mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockRejectedValueOnce(new Error('Không thể tải năng lực'))
      .mockResolvedValueOnce(candidates);
    (options.routingAdapter as any).loadAssignmentCandidates = read;
    await mount(options);
    act(() => selection.handleModeChange('employee'));
    expect(selection.isAssignmentReady).toBe(false);
    await act(async () => renderer.update(<Harness options={{ ...options, routingContext: { region: 'Miền Bắc' } }} />));
    expect(selection.candidatesVM.error).toBeTruthy();
    await act(async () => resolveOld(candidates));
    expect(selection.employeeOptions).toEqual([]);
    await act(async () => selection.candidatesVM.retry());
    expect(selection.candidatesVM.error).toBeUndefined();
    expect(selection.employeeOptions).toHaveLength(2);
    expect(read).toHaveBeenLastCalledWith({ region: 'Miền Bắc', projectKey: undefined });
  });

  it('clears employee-first state when the ticket changes', async () => {
    const options = makeOptions(); await mount(options);
    act(() => selection.handleModeChange('employee'));
    act(() => selection.handleEmployeeChange('minh@example.com'));
    await act(async () => renderer.update(<Harness options={{ ...options, ticket: { ...options.ticket, id: 99 } }} />));
    expect(selection.selectedEmployee).toBe('');
    expect(selection.employeeFirst).toBe(false);
  });

  it('clears hidden capability filters on entry and when removing the selected employee', async () => {
    const options = makeOptions();
    options.routingContext = { region: 'Miền Nam', domainKey: 'APP', specializationKey: 'ERP' };
    await mount(options);
    expect(selection.employeeOptions).toHaveLength(1);
    act(() => selection.handleModeChange('employee'));
    expect(selection.routingSelection).toEqual({ domainKey: '', specializationKey: '', technologyKey: '' });
    expect(selection.employeeOptions).toHaveLength(2);
    act(() => selection.handleEmployeeChange('minh@example.com'));
    await act(async () => selection.handleTeamChange('7'));
    await act(async () => selection.handleSpecializationChange('NET'));
    act(() => selection.handleEmployeeChange(''));
    expect(selection.routingSelection).toEqual({ domainKey: '', specializationKey: '', technologyKey: '' });
    expect(selection.employeeOptions).toHaveLength(2);
    expect(selection.vm.values).toMatchObject({ assignedTeamId: '', primaryAssigneeId: '', collaboratorIds: [] });
    expect(selection.isAssignmentReady).toBe(false);
  });

  it('starts a fresh capability selection when switching to another employee', async () => {
    await mount(makeOptions());
    act(() => selection.handleModeChange('employee'));
    act(() => selection.handleEmployeeChange('minh@example.com'));
    await act(async () => selection.handleTeamChange('8'));
    act(() => selection.handleSpecializationChange('SYS'));
    act(() => selection.handleEmployeeChange('an@example.com'));
    expect(selection.routingSelection.specializationKey).toBe('');
    expect(selection.routingSelection.domainKey).toBe('APP');
    expect(selection.routingSpecializationOptions.map((s) => s.value)).toEqual(['ERP']);
    expect(selection.domainOptions.map((d) => d.value)).toEqual(['', 'APP']);
    expect(selection.vm.values.assignedTeamId).toBe('9');
    expect(selection.vm.values.primaryAssigneeId).toBe('an@example.com');
  });

  it('does not apply late ticket capability context while the employee criteria are hidden', async () => {
    const options = makeOptions(); await mount(options);
    act(() => selection.handleModeChange('employee'));
    await act(async () => renderer.update(<Harness options={{ ...options,
      routingContext: { region: 'Miền Nam', domainKey: 'APP', specializationKey: 'ERP' },
    }} />));
    expect(selection.employeeOptions).toHaveLength(2);
    expect(selection.hasValidRoutingSelection).toBe(false);
    expect(selection.showAssignmentDetails).toBe(false);
    act(() => selection.handleEmployeeChange('minh@example.com'));
    expect(selection.routingSelection).toEqual({ domainKey: 'INFRA', specializationKey: '', technologyKey: '' });
    expect(selection.teamOptions.map((team) => team.value)).toEqual(['7', '8']);
  });

  it.each([true, false])('preserves required capability rules after employee-first disclosure (OutOfScope=%s)', async (outOfScope) => {
    const options = makeOptions(outOfScope);
    options.routingContext = { region: 'Miền Nam' };
    await mount(options);
    act(() => selection.handleModeChange('employee'));
    expect(selection.isAssignmentReady).toBe(false);
    act(() => selection.handleEmployeeChange('minh@example.com'));
    expect(selection.isAssignmentReady).toBe(false);
    await act(async () => selection.handleTeamChange('7'));
    expect(selection.routingSelection.specializationKey).toBe('');
    expect(selection.isAssignmentReady).toBe(true);
    await act(async () => selection.handleSpecializationChange('NET'));
    expect(selection.isAssignmentReady).toBe(true);
  });

  it('auto-fills both team and domain when employee has single team and single domain', async () => {
    await mount(makeOptions());
    act(() => selection.handleModeChange('employee'));
    act(() => selection.handleEmployeeChange('an@example.com'));
    expect(selection.vm.values.assignedTeamId).toBe('9');
    expect(selection.routingSelection.domainKey).toBe('APP');
    expect(selection.selectionNotice).toBe('Đã tự động điền nhóm phụ trách và lĩnh vực duy nhất của nhân viên.');
  });

  it('uses the selected employee support region as routing region when the ticket has no region', async () => {
    const options = makeOptions(true);
    const employee = { ...candidates[0], teamId: 7, supportCapabilities: [
      { domainKey: 'INFRA', specializationKey: 'NET', region: 'Miền Nam' },
    ] };
    options.availableTeams = [{ value: '7', label: 'group dev (GDEV)' }];
    options.routingContext = {};
    options.isRoutingContextReady = false;
    (options.routingAdapter!.loadAssignmentCandidates as jest.Mock).mockResolvedValue([employee]);
    await mount(options);

    act(() => selection.handleModeChange('employee'));
    await act(async () => { selection.handleEmployeeChange('minh@example.com'); });

    expect(selection.effectiveRegionLabel).toBe('Miền Nam');
    expect(selection.assignmentValues).toMatchObject({ routingRegion: 'Miền Nam', assigneeRegion: 'Miền Nam' });
    expect(options.routingAdapter!.suggestTeam).toHaveBeenLastCalledWith(expect.objectContaining({
      region: 'Miền Nam', domainKey: 'INFRA',
    }));
    expect(selection.isAssignmentReady).toBe(true);
  });

  it('auto-fills only domain when employee has multiple teams and single domain', async () => {
    await mount(makeOptions());
    act(() => selection.handleModeChange('employee'));
    act(() => selection.handleEmployeeChange('minh@example.com'));
    expect(selection.vm.values.assignedTeamId).toBe('');
    expect(selection.routingSelection.domainKey).toBe('INFRA');
    expect(selection.selectionNotice).toBe('Đã tự động điền lĩnh vực. Vui lòng chọn nhóm tham gia của nhân viên.');
  });

  it.each([false, true])('retains valid assignment and blocks stale submission during source refresh (employee-first=%s)', async (employeeFirst) => {
    const options = makeOptions(false);
    options.routingContext = { region: 'Miền Bắc', domainKey: 'INFRA', specializationKey: 'NET' };
    const collaborator = { teamId: 7, userId: 'NV3', userEmail: 'lan@example.com', userName: 'Lê Thị Lan', isActive: true, activeTicketCount: 0 };
    const assignee = { teamId: 7, userId: 'NV1', userEmail: 'minh@example.com', userName: 'Nguyễn Văn Minh', isActive: true, activeTicketCount: 0 };
    (options.catalogAdapter as any).loadTeamMembers = jest.fn().mockResolvedValue([assignee, collaborator]);
    let resolveNext!: (items: readonly ITicketAssignmentCandidate[]) => void;
    const read = jest.fn().mockResolvedValueOnce(candidates)
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNext = resolve; }));
    (options.routingAdapter as any).loadAssignmentCandidates = read;
    await mount(options);
    if (employeeFirst) {
      act(() => selection.handleModeChange('employee'));
      act(() => selection.handleEmployeeChange('minh@example.com'));
    }
    await act(async () => selection.handleTeamChange('7'));
    if (!employeeFirst) act(() => selection.handleAssigneeChange('minh@example.com'));
    act(() => selection.handleCollaboratorChange(collaborator, true));
    await act(async () => selection.handleSpecializationChange('SYS'));
    const retained = { assignedTeamId: '7', primaryAssigneeId: 'minh@example.com', collaboratorIds: ['lan@example.com'] };
    expect(selection.vm.values).toMatchObject(retained);
    expect(selection.isAssignmentReady).toBe(true);

    await act(async () => renderer.update(<Harness options={{ ...options,
      routingContext: { ...options.routingContext, region: 'Miền Nam' },
    }} />));
    expect(selection.routingSelection.specializationKey).toBe('SYS');
    expect(selection.vm.values).toMatchObject(retained);
    expect(selection.isAssignmentReady).toBe(false);
    await act(async () => { expect(await selection.vm.submitAssignment()).toBe(false); });
    expect(options.onSubmitAssignment).not.toHaveBeenCalled();
    expect(read).toHaveBeenLastCalledWith({ region: 'Miền Nam', projectKey: undefined });

    await act(async () => resolveNext(candidates));
    expect(selection.vm.values).toMatchObject(retained);
    expect(selection.isAssignmentReady).toBe(true);
    await act(async () => { expect(await selection.vm.submitAssignment()).toBe(true); });
    expect(options.onSubmitAssignment).toHaveBeenLastCalledWith(expect.objectContaining({
      ...retained, routingRegion: 'Miền Nam', routingSpecializationKey: 'SYS',
    }));
  });

  it('reloads the assignment selection when changing an existing Domain', async () => {
    const options = makeOptions();
    options.routingContext = { region: 'Miền Nam', domainKey: 'INFRA' };
    await mount(options);
    await act(async () => selection.handleTeamChange('7'));
    act(() => selection.handleAssigneeChange('minh@example.com'));
    await act(async () => selection.handleDomainChange('APP'));
    expect(selection.vm.values).toMatchObject({ assignedTeamId: '', primaryAssigneeId: '', collaboratorIds: [] });
    expect(selection.eligibilityMessage).toBeUndefined();
    expect(options.routingAdapter!.suggestTeam).toHaveBeenLastCalledWith(expect.objectContaining({ domainKey: 'APP' }));
    expect(selection.isAssignmentReady).toBe(false);
    await act(async () => { expect(await selection.vm.submitAssignment()).toBe(false); });
    expect(options.onSubmitAssignment).not.toHaveBeenCalled();
  });

  it('blocks manual assignment while the authoritative context is pending and resumes once ready', async () => {
    const options = makeOptions();
    options.routingContext = { region: 'Miền Bắc' };
    await mount(options);
    await act(async () => selection.handleDomainChange('INFRA'));
    await act(async () => selection.handleTeamChange('7'));
    act(() => selection.handleAssigneeChange('minh@example.com'));
    expect(selection.isAssignmentReady).toBe(true);
    await act(async () => renderer.update(<Harness options={{ ...options, isRoutingContextReady: false }} />));
    expect(selection.effectiveRegionLabel).toContain('Đang tải');
    expect(selection.isAssignmentReady).toBe(false);
    await act(async () => { expect(await selection.vm.submitAssignment()).toBe(false); });
    expect(options.onSubmitAssignment).not.toHaveBeenCalled();
    await act(async () => renderer.update(<Harness options={{ ...options, isRoutingContextReady: true }} />));
    expect(selection.isAssignmentReady).toBe(true);
  });

  it('formats team dropdown options with clean name and code without rank or priority decoration', async () => {
    const options = makeOptions();
    options.availableTeams = [{ value: '7', label: 'Team 7 (TEAM-7)' }];
    options.routingContext = { region: 'Miền Nam', domainKey: 'INFRA' };
    options.routingAdapter!.suggestTeam = jest.fn().mockResolvedValue({
      suggestedTeam: {
        teamId: 7,
        teamCode: 'TEAM-7',
        teamName: 'Team 7',
        totalScore: 95,
        highestPriority: 1,
        matchReasons: ['Hạ tầng'],
        eligibleMemberIds: ['NV1'],
        eligibleMemberCount: 1,
      },
      rankedTeams: [
        {
          teamId: 7,
          teamCode: 'TEAM-7',
          teamName: 'Team 7',
          totalScore: 95,
          highestPriority: 1,
          matchReasons: ['Hạ tầng'],
          eligibleMemberIds: ['NV1'],
          eligibleMemberCount: 1,
        },
      ],
      requiresManualDispatch: false,
      isConflict: false,
    });

    await mount(options);

    const team7 = selection.teamOptions.find((t) => t.value === '7');
    expect(team7).toBeDefined();
    expect(team7?.label).toBe('Team 7 (TEAM-7)');
    expect(team7?.label).not.toContain('Hạng');
    expect(team7?.label).not.toContain('Ưu tiên');
    expect(team7?.label).not.toContain('Điểm');
  });
});
