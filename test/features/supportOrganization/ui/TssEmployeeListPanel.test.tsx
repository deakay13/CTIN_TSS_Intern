import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TssEmployeeListPanel } from '../../../../src/features/supportOrganization/ui/components/TssEmployeeListPanel';
import { HrmSyncPanel } from '../../../../src/features/supportOrganization/ui/components/HrmSyncPanel';

jest.mock('../../../../src/core/hooks', () => ({ useIsMobile: () => false }));
jest.mock('../../../../src/core/ui/Toast', () => ({
  useToast: () => ({ error: jest.fn() }),
}));
jest.mock('../../../../src/core/ui', () => ({ DataTable: () => null }));
jest.mock('../../../../src/core/ui/fields', () => ({
  ConfirmDialog: ({ open, onConfirm }: any) => open
    ? React.createElement('button', { id: 'confirm-full-sync', onClick: onConfirm }, 'confirm')
    : null,
}));
jest.mock('../../../../src/features/supportOrganization/ui/components/TssEmployeeCardList', () => ({
  TssEmployeeCardList: () => null,
}));

describe('TssEmployeeListPanel', () => {
  it('opens confirmation and invokes full synchronization instead of rendering HrmSyncPanel', async () => {
    const viewModel = {
      employees: [],
      filteredEmployees: [],
      isLoading: false,
      isSynchronizing: false,
      searchQuery: '',
      statusFilter: 'ALL',
      togglingEmployeeId: null,
      synchronizationResult: undefined,
      synchronizationError: undefined,
      loadEmployees: jest.fn().mockResolvedValue(undefined),
      setSearchQuery: jest.fn(),
      setStatusFilter: jest.fn(),
      toggleEmployeeStatus: jest.fn().mockResolvedValue(undefined),
      synchronizeTssEmployees: jest.fn().mockResolvedValue(undefined),
      clearSynchronizationFeedback: jest.fn(),
    } as any;

    let renderer: ReactTestRenderer;
    await act(async () => {
      renderer = create(React.createElement(TssEmployeeListPanel, { viewModel }));
    });

    const syncButton = renderer!.root.findAll(
      (node: any) => node.props && node.props.text === 'Đồng bộ',
    )[0];
    act(() => syncButton.props.onClick());
    expect(renderer!.root.findByProps({ id: 'confirm-full-sync' })).toBeDefined();

    await act(async () => {
      renderer!.root.findByProps({ id: 'confirm-full-sync' }).props.onClick();
    });

    expect(viewModel.synchronizeTssEmployees).toHaveBeenCalledTimes(1);
    expect(renderer!.root.findAllByType(HrmSyncPanel)).toHaveLength(0);
  });
});
