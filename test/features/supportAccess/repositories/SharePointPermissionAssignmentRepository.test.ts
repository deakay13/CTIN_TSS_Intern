import { SharePointPermissionAssignmentRepository } from '../../../../src/features/supportAccess/repositories/SharePointPermissionAssignmentRepository';

describe('SharePointPermissionAssignmentRepository', () => {
  it('queries only active requested principals with an escaped server-side filter', async () => {
    const repository = new SharePointPermissionAssignmentRepository({} as any);
    const getAllItems = jest.spyOn(repository as any, 'getAllItems').mockResolvedValue([]);

    await repository.getAssignmentsByPrincipals(["o'hara@ctin.vn", 'TEAM_HN']);

    expect(getAllItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        filter: expect.stringContaining("PrincipalKey eq 'o''hara@ctin.vn'"),
        select: expect.arrayContaining(['PermissionSetId/Id', 'PermissionSetId/PermissionSetCode']),
        expand: ['PermissionSetId'],
      })
    );
    expect(getAllItems).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ filter: expect.stringContaining('IsActive eq 1') })
    );
  });
});
