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

  it('logs a JSON diagnostic when SharePoint returns HTML in DataScopeJson', async () => {
    const repository = new SharePointPermissionAssignmentRepository({} as any);
    const getAllItems = jest.spyOn(repository as any, 'getAllItems').mockResolvedValue([{
      Id: 24,
      Title: 'user@ctin.vn',
      PrincipalKey: 'user@ctin.vn',
      PrincipalType: 'User',
      DataScopeJson: '<div class="ExternalClass">&#123;&quot;scopeType&quot;:&quot;All&quot;&#125;</div>',
      IsActive: true,
    }]);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await repository.getAllAssignments();

    expect(getAllItems).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"event": "ADM_DATA_SCOPE_JSON_SOURCE_DIAGNOSTIC"'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"assignmentId": 24'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"origin": "SharePoint list field"'));
    warn.mockRestore();
  });

  it('normalizes a SharePoint Rich Text wrapper when it contains valid JSON', async () => {
    const repository = new SharePointPermissionAssignmentRepository({} as any);
    jest.spyOn(repository as any, 'getAllItems').mockResolvedValue([{
      Id: 25,
      PrincipalKey: 'user@ctin.vn',
      PrincipalType: 'User',
      DataScopeJson: '<div class="ExternalClass">&#123;&quot;scopeType&quot;:&quot;All&quot;&#125;</div>',
      IsActive: true,
    }]);
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const [assignment] = await repository.getAllAssignments();

    expect(assignment.dataScopeJson).toBe('{"scopeType":"All"}');
    expect(info).toHaveBeenCalledWith(expect.stringContaining('"event": "ADM_DATA_SCOPE_JSON_NORMALIZED"'));
    info.mockRestore();
    warn.mockRestore();
  });
});
