import SharePointDataScopePreviewRepository from '../../../../src/features/supportAccess/repositories/SharePointDataScopePreviewRepository';
import type { EffectiveDataScopeExpression } from '../../../../src/features/supportAccess/domain/models';

const allScope = (): EffectiveDataScopeExpression => ({
  isSystemAdmin: false, all: true, keyedScopes: {}, dynamicScopes: [], sources: [], issues: [],
});

const participantScope = (): EffectiveDataScopeExpression => ({
  isSystemAdmin: false, all: false, keyedScopes: {}, dynamicScopes: ['Participating'], sources: [], issues: [],
});

const regionScope = (regions: readonly string[]): EffectiveDataScopeExpression => ({
  isSystemAdmin: false, all: false, keyedScopes: { Region: [...regions] }, dynamicScopes: [], sources: [], issues: [],
});

const ticketRow = {
  Id: 7,
  TicketCode: 'TKT-007',
  CustomerId: { Id: 10, CustomerCode: 'CUS-01', Region: 'North' },
  ProjectId: { Id: 20, ProjectCode: 'PRJ-01' },
  AssignedTeamId: { Id: 30, TeamCode: 'TEAM-01' },
  Author: { Id: 40, EMail: 'creator@ctin.vn' },
  PrimaryAssignee: { Id: 50, EMail: 'assignee@ctin.vn' },
};

describe('SharePointDataScopePreviewRepository', () => {
  it('queries the real ticket schema with select/expand and maps the first page', async () => {
    const repository = new SharePointDataScopePreviewRepository({ spHttpClient: {} } as never);
    const getItems = jest.spyOn(repository, 'getItems')
      .mockResolvedValueOnce({ items: [ticketRow], nextLink: 'https://next-page' })
      .mockResolvedValueOnce({ items: [{ Id: 10, CustomerCode: 'CUS-01', Region: 'North' }] });

    await expect(repository.loadPage({ effectiveScope: allScope(), testUserEmail: '' })).resolves.toEqual({
      tickets: [{
        id: 7, ticketNumber: 'TKT-007', customerKey: 'CUS-01', regionKey: 'North', projectKey: 'PRJ-01',
        assignedTeamKey: 'TEAM-01', createdByEmail: 'creator@ctin.vn', primaryAssigneeEmail: 'assignee@ctin.vn', participantEmails: [],
      }],
      continuationToken: 'https://next-page',
    });
    expect(getItems).toHaveBeenCalledWith('TSS_Tickets', expect.objectContaining({
      select: expect.arrayContaining(['CustomerId/Id', 'ProjectId/ProjectCode', 'AssignedTeamId/TeamCode', 'Author/EMail', 'PrimaryAssignee/EMail']),
      expand: ['CustomerId', 'ProjectId', 'AssignedTeamId', 'Author', 'PrimaryAssignee'],
      filter: 'Id gt 0', top: 50, orderBy: [{ field: 'Id', ascending: false }],
    }), undefined);
  });

  it('resolves active participant Ticket IDs and uses them for filter and mapping', async () => {
    const repository = new SharePointDataScopePreviewRepository({ spHttpClient: {} } as never);
    const getItems = jest.spyOn(repository, 'getItems')
      .mockResolvedValueOnce({ items: [{ TicketId: { Id: 7 } }] })
      .mockResolvedValueOnce({ items: [ticketRow] })
      .mockResolvedValueOnce({ items: [{ Id: 10, CustomerCode: 'CUS-01', Region: 'North' }] });

    const result = await repository.loadPage({ effectiveScope: participantScope(), testUserEmail: 'Viewer@CTIN.VN' });
    expect(getItems.mock.calls[0][1]).toEqual(expect.objectContaining({
      select: ['TicketId/Id'], expand: ['TicketId'], filter: "ParticipantKey eq 'viewer@ctin.vn' and IsActive eq 1",
    }));
    expect(getItems.mock.calls[1][1]).toEqual(expect.objectContaining({ filter: 'Id eq 7' }));
    expect(getItems.mock.calls[2][1]).toEqual(expect.objectContaining({
      select: ['Id', 'CustomerCode', 'Region'], filter: 'Id eq 10',
    }));
    expect(result.tickets[0].participantEmails).toEqual(['viewer@ctin.vn']);
  });

  it('resolves an English region scope against Vietnamese SharePoint region text, including nationwide customers', async () => {
    const repository = new SharePointDataScopePreviewRepository({ spHttpClient: {} } as never);
    const nationwideTicketRow = {
      ...ticketRow,
      CustomerId: { Id: 1, CustomerCode: 'CUS-NW', Region: 'Toàn quốc' },
    };
    const getAllItems = jest.spyOn(repository, 'getAllItems').mockResolvedValueOnce([
      { Id: 1, Region: 'Toàn quốc' },
      { Id: 2, Region: 'Miền Nam' },
      { Id: 3, Region: 'Miền Trung' },
    ]);
    const getItems = jest.spyOn(repository, 'getItems')
      .mockResolvedValueOnce({ items: [nationwideTicketRow] })
      .mockResolvedValueOnce({ items: [{ Id: 1, CustomerCode: 'CUS-NW', Region: 'Toàn quốc' }] });

    const result = await repository.loadPage({ effectiveScope: regionScope(['Central']), testUserEmail: '' });

    expect(getAllItems.mock.calls[0][1]).toEqual(expect.objectContaining({
      select: ['Id', 'Region'],
    }));
    expect(getItems.mock.calls[0][1]).toEqual(expect.objectContaining({
      filter: '(CustomerId eq 1 or CustomerId eq 3)',
    }));
    expect(result.tickets[0].regionKey).toBe('Toàn quốc');
  });

  it('uses an opaque nextLink and fails closed for invalid schema rows', async () => {
    const repository = new SharePointDataScopePreviewRepository({ spHttpClient: {} } as never);
    jest.spyOn(repository, 'getItems').mockResolvedValue({
      items: [{ Id: 10, CustomerCode: 'CUS-01', Region: 'North' }],
    });
    const getItemsByUrl = jest.spyOn(repository, 'getItemsByUrl').mockResolvedValue({ items: [{ ...ticketRow, TicketCode: '' }] });
    await expect(repository.loadPage({ effectiveScope: allScope(), testUserEmail: '', continuationToken: 'https://opaque-link' }))
      .rejects.toThrow('TSS_Tickets.TicketCode is invalid.');
    expect(getItemsByUrl).toHaveBeenCalledWith('https://opaque-link', undefined);
  });
});
