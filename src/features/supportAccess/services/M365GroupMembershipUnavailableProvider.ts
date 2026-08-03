import type {
  IM365GroupMembershipProvider,
  IM365GroupMembershipResult,
  IPermissionPreviewUser,
} from '../domain/models';

export class M365GroupMembershipUnavailableProvider implements IM365GroupMembershipProvider {
  public async getGroupsForUser(_user: IPermissionPreviewUser): Promise<IM365GroupMembershipResult> {
    return {
      status: 'unavailable',
      reason: 'tenant-permission-not-configured',
      groupIds: [],
    };
  }
}
