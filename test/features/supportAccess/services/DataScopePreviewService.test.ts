import DataScopePreviewService from '../../../../src/features/supportAccess/services/DataScopePreviewService';
import type { IDataScopePreviewDataSource } from '../../../../src/features/supportAccess/services/IDataScopePreviewDataSource';
import type { PermissionAssignment } from '../../../../src/features/supportAccess/domain/models';

const assignment = (dataScopeJson = '{"scopeType":"Own"}', isActive = true): PermissionAssignment => ({
  id: 1, principalKey: 'viewer@ctin.vn', principalType: 'User', permissionSetId: 1,
  permissionSetCode: 'ADM_SYS_ADMIN', dataScopeJson, isActive,
});

describe('DataScopePreviewService', () => {
  it('blocks inactive, invalid JSON and invalid dynamic email before datasource access', async () => {
    const source: jest.Mocked<IDataScopePreviewDataSource> = { loadPage: jest.fn() };
    const service = new DataScopePreviewService(source);
    expect(service.evaluate(assignment('{', true), 'viewer@ctin.vn').canLoad).toBe(false);
    expect(service.evaluate(assignment(undefined as never, false), 'viewer@ctin.vn').canLoad).toBe(false);
    expect(service.evaluate(assignment(), 'invalid').canLoad).toBe(false);
    await expect(service.loadPage(assignment(), 'invalid')).rejects.toThrow('DATA_SCOPE_PREVIEW_UNAVAILABLE');
    expect(source.loadPage).not.toHaveBeenCalled();
  });

  it('normalizes the test email and delegates paging to the datasource', async () => {
    const source: jest.Mocked<IDataScopePreviewDataSource> = {
      loadPage: jest.fn().mockResolvedValue({ tickets: [], continuationToken: 'next' }),
    };
    const service = new DataScopePreviewService(source);
    await expect(service.loadPage(assignment(), ' Viewer@CTIN.VN ', 'opaque')).resolves.toEqual({ tickets: [], continuationToken: 'next' });
    expect(source.loadPage).toHaveBeenCalledWith(expect.objectContaining({ testUserEmail: 'viewer@ctin.vn', continuationToken: 'opaque' }));
  });
});
