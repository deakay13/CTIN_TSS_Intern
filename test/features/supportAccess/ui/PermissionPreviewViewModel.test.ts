import { PermissionPreviewViewModel } from '../../../../src/features/supportAccess/ui/viewmodels/PermissionPreviewViewModel';
import { AuthorizationService } from '../../../../src/features/supportAccess/services';
import {
  MockPermissionActionRepository,
  MockPermissionSetRepository,
  MockPermissionAssignmentRepository
} from '../../../../src/features/supportAccess/repositories/mock';

describe('PermissionPreviewViewModel', () => {
  it('should load preview data for given target user', async () => {
    const service = new AuthorizationService(
      new MockPermissionActionRepository(),
      new MockPermissionSetRepository(),
      new MockPermissionAssignmentRepository()
    );
    const vm = new PermissionPreviewViewModel(service);

    await vm.loadUserPreview('agent@ctin.vn');
    expect(vm.targetUserEmail).toBe('agent@ctin.vn');
    expect(vm.actionScopes['ticket.read']).toBeDefined();
    expect(vm.actionScopes['ticket.read'].keyedScopes.Region).toEqual(['MB', 'MN']);
  });
});
