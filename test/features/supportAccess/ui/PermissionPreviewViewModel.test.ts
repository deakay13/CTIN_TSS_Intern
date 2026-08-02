import { PermissionPreviewViewModel } from '../../../../src/features/supportAccess/ui/viewmodels/PermissionPreviewViewModel';

describe('PermissionPreviewViewModel', () => {
  it('loads the service result without accepting fabricated target memberships', async () => {
    const service = {
      preview: jest.fn().mockResolvedValue({
        targetUser: { email: 'agent@ctin.vn', displayName: 'Nguyễn Văn An', status: 'active' },
        principals: [], rows: [], coverageWarnings: [],
      }),
    };
    const vm = new PermissionPreviewViewModel(service);

    await vm.loadUserPreview('agent@ctin.vn', 'viewer@ctin.vn');
    expect(vm.targetUserEmail).toBe('agent@ctin.vn');
    expect(vm.result?.targetUser.displayName).toBe('Nguyễn Văn An');
    expect(service.preview).toHaveBeenCalledWith({ viewerEmail: 'viewer@ctin.vn', targetUpn: 'agent@ctin.vn' });
  });
});
