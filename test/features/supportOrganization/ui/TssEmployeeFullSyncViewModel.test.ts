import { TssEmployeeViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/TssEmployeeViewModel';
import type { ITssEmployeeSynchronizationResult } from '../../../../src/features/supportOrganization/domain/models/TssEmployeeSynchronization';

describe('TssEmployeeViewModel full synchronization', () => {
  it('tracks full synchronization, stores the result, and reloads employees', async () => {
    const synchronizationResult: ITssEmployeeSynchronizationResult = {
      createdCount: 1,
      updatedCount: 2,
      deactivatedCount: 1,
      skippedCount: 0,
      warnings: [],
      failures: [],
    };
    const mockService = {
      synchronizeTssEmployees: jest.fn().mockResolvedValue(synchronizationResult),
      getAllTssEmployees: jest.fn().mockResolvedValue([]),
    } as any;
    const viewModel = new TssEmployeeViewModel(mockService);

    await viewModel.synchronizeTssEmployees();

    expect(mockService.synchronizeTssEmployees).toHaveBeenCalledTimes(1);
    expect(mockService.getAllTssEmployees).toHaveBeenCalledTimes(1);
    expect(viewModel.isSynchronizing).toBe(false);
    expect(viewModel.synchronizationResult).toEqual(synchronizationResult);
    expect(viewModel.synchronizationError).toBeUndefined();
  });

  it('prevents an overlapping synchronization', async () => {
    let resolveSynchronization: ((value: unknown) => void) | undefined;
    const synchronization = new Promise((resolve) => {
      resolveSynchronization = resolve;
    });
    const mockService = {
      synchronizeTssEmployees: jest.fn().mockReturnValue(synchronization),
      getAllTssEmployees: jest.fn().mockResolvedValue([]),
    } as any;
    const viewModel = new TssEmployeeViewModel(mockService);

    const first = viewModel.synchronizeTssEmployees();
    await viewModel.synchronizeTssEmployees();
    expect(mockService.synchronizeTssEmployees).toHaveBeenCalledTimes(1);

    resolveSynchronization!({
      createdCount: 0,
      updatedCount: 0,
      deactivatedCount: 0,
      skippedCount: 0,
      warnings: [],
      failures: [],
    });
    await first;
  });

  it('exposes a retryable synchronization error and clears feedback', async () => {
    const mockService = {
      synchronizeTssEmployees: jest.fn().mockRejectedValue(new Error('TestSite unavailable')),
      getAllTssEmployees: jest.fn().mockResolvedValue([]),
    } as any;
    const viewModel = new TssEmployeeViewModel(mockService);

    await viewModel.synchronizeTssEmployees();

    expect(viewModel.isSynchronizing).toBe(false);
    expect(viewModel.synchronizationError).toContain('TestSite unavailable');
    viewModel.clearSynchronizationFeedback();
    expect(viewModel.synchronizationError).toBeUndefined();
    expect(viewModel.synchronizationResult).toBeUndefined();
  });
});
