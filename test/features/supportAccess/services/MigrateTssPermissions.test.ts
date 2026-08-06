import * as path from 'path';

const migration = require(path.resolve(
  process.cwd(),
  '.docs/knowledge/sharepoint/migrate-tss-permissions.js',
));

const createState = (): any => {
  const actions = migration.MANIFEST.actions.map((action: any, index: number) => ({
    id: index + 1,
    actionCode: action.code,
    title: action.title,
    description: action.description,
    category: action.category,
  })).concat([
    { id: 101, actionCode: 'adm.employee.view', title: 'Action legacy' },
    { id: 102, actionCode: 'ticket.custom', title: 'Ticket tuỳ chỉnh' },
  ]);
  const permissionSets = migration.MANIFEST.permissionSets.map((set: any, index: number) => ({
    id: index + 1,
    permissionSetCode: set.code,
    title: set.title,
    description: set.description,
  }));
  const actionId = (code: string): number => actions.find((item: any) => item.actionCode === code).id;
  const setId = (code: string): number => permissionSets.find((item: any) => item.permissionSetCode === code).id;
  const mappings = [
    { id: 1, permissionSetId: setId('ADM_SYS_ADMIN'), permissionSetCode: 'ADM_SYS_ADMIN', permissionActionId: actionId('ticket.read'), actionCode: 'ticket.read' },
    { id: 2, permissionSetId: setId('ADM_SYS_ADMIN'), permissionSetCode: 'ADM_SYS_ADMIN', permissionActionId: actionId('adm.employee.sync'), actionCode: 'adm.employee.sync' },
    { id: 3, permissionSetId: setId('TKT_DISPATCHER'), permissionSetCode: 'TKT_DISPATCHER', permissionActionId: actionId('adm.employee.sync'), actionCode: 'adm.employee.sync' },
    { id: 4, permissionSetId: setId('TKT_DISPATCHER'), permissionSetCode: 'TKT_DISPATCHER', permissionActionId: actionId('ticket.read'), actionCode: 'ticket.read' },
    { id: 5, permissionSetId: setId('MDM_PROJECT_OWNER'), permissionSetCode: 'MDM_PROJECT_OWNER', permissionActionId: actionId('ticket.custom'), actionCode: 'ticket.custom' },
  ];
  return { actions, permissionSets, mappings };
};

const createClient = (state: any, calls: string[] = []): any => ({
  createItem: async (listTitle: string, payload: any) => {
    calls.push(`create:${listTitle}`);
    if (listTitle === 'TSS_PermissionSetActions') {
      const permissionSet = state.permissionSets.find((item: any) => item.id === payload.PermissionSetIdId);
      const action = state.actions.find((item: any) => item.id === payload.PermissionActionIdId);
      state.mappings.push({
        id: Math.max(0, ...state.mappings.map((item: any) => item.id)) + 1,
        permissionSetId: permissionSet.id,
        permissionSetCode: permissionSet.permissionSetCode,
        permissionActionId: action.id,
        actionCode: action.actionCode,
      });
    }
  },
  updateItem: async (): Promise<void> => undefined,
  deleteItem: async (listTitle: string, id: number) => {
    calls.push(`delete:${listTitle}`);
    state.mappings = state.mappings.filter((item: any) => item.id !== id);
  },
  readActions: async () => state.actions,
  readPermissionSets: async () => state.permissionSets,
  readPermissionSetActions: async () => state.mappings,
});

const createFullResetState = (): any => {
  const state = createState();
  const sysAdminSet = state.permissionSets.find((item: any) => item.permissionSetCode === 'ADM_SYS_ADMIN');
  const teamLeadSetId = Math.max(...state.permissionSets.map((item: any) => item.id)) + 1;
  const customSetId = teamLeadSetId + 1;
  state.permissionSets.push(
    { id: teamLeadSetId, permissionSetCode: 'TL_L1', title: 'Alias Team Lead', description: '' },
    { id: customSetId, permissionSetCode: 'CUSTOM_SET', title: 'Custom', description: '' },
  );
  state.assignments = [
    {
      id: 1,
      principalKey: 'minhnv@ctin.vn',
      principalType: 'User',
      permissionSetId: sysAdminSet.id,
      permissionSetCode: 'ADM_SYS_ADMIN',
      dataScopeJson: '{"scopeType":"All"}',
      isActive: true,
    },
    {
      id: 2,
      principalKey: 'lead@ctin.vn',
      principalType: 'User',
      permissionSetId: teamLeadSetId,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '<div class="ExternalClass">{&quot;scopeType&quot;:&quot;Own&quot;}</div>',
      isActive: false,
    },
    {
      id: 3,
      principalKey: 'lead@ctin.vn',
      principalType: 'User',
      permissionSetId: teamLeadSetId,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '<div>{&quot;scopeType&quot;:&quot;Own&quot;}</div>',
      isActive: false,
    },
    {
      id: 4,
      principalKey: 'custom@ctin.vn',
      principalType: 'User',
      permissionSetId: customSetId,
      permissionSetCode: 'CUSTOM_SET',
      dataScopeJson: '{"scopeType":"All"}',
      isActive: true,
    },
  ];
  return state;
};

const createFullResetClient = (
  state: any,
  calls: string[] = [],
  options: { failRecycleList?: string; failCreateList?: string; failAssignmentSource?: string } = {},
): any => {
  const nextId = (rows: any[]): number => Math.max(0, ...rows.map((item: any) => Number(item.id) || 0)) + 1;
  const fieldsByList: Record<string, string[]> = {
    TSS_PermissionActions: ['Title', 'ActionCode', 'Description', 'Category'],
    TSS_PermissionSets: ['Title', 'PermissionSetCode', 'Description'],
    TSS_PermissionSetActions: ['PermissionSetId', 'PermissionActionId'],
    TSS_PermissionAssignments: ['Title', 'PrincipalKey', 'PrincipalType', 'PermissionSetId', 'DataScopeJson', 'IsActive'],
  };

  return {
    getListFields: async (listTitle: string) => (fieldsByList[listTitle] || []).map((internalName) => ({ internalName })),
    setSchemaInfo: jest.fn(),
    readActions: async () => state.actions,
    readPermissionSets: async () => state.permissionSets,
    readPermissionSetActions: async () => state.mappings,
    readPermissionAssignments: async () => state.assignments,
    updateItem: async (): Promise<void> => undefined,
    recycleItem: async (listTitle: string, id: number): Promise<void> => {
      calls.push(`recycle:${listTitle}:${id}`);
      if (options.failRecycleList === listTitle) throw new Error(`recycle failed for ${listTitle}`);
      if (listTitle === 'TSS_PermissionSetActions') state.mappings = state.mappings.filter((item: any) => item.id !== id);
      if (listTitle === 'TSS_PermissionAssignments') state.assignments = state.assignments.filter((item: any) => item.id !== id);
      if (listTitle === 'TSS_PermissionSets') state.permissionSets = state.permissionSets.filter((item: any) => item.id !== id);
      if (listTitle === 'TSS_PermissionActions') state.actions = state.actions.filter((item: any) => item.id !== id);
    },
    createItem: async (listTitle: string, payload: any): Promise<any> => {
      calls.push(`create:${listTitle}`);
      if (options.failCreateList === listTitle) throw new Error(`create failed for ${listTitle}`);
      if (listTitle === 'TSS_PermissionActions') {
        const created = {
          id: nextId(state.actions), actionCode: payload.ActionCode, title: payload.Title,
          description: payload.Description || '', category: payload.Category || '',
        };
        state.actions.push(created);
        return created;
      }
      if (listTitle === 'TSS_PermissionSets') {
        const created = {
          id: nextId(state.permissionSets), permissionSetCode: payload.PermissionSetCode,
          title: payload.Title, description: payload.Description || '',
        };
        state.permissionSets.push(created);
        return created;
      }
      if (listTitle === 'TSS_PermissionSetActions') {
        const permissionSet = state.permissionSets.find((item: any) => item.id === payload.PermissionSetIdId);
        const action = state.actions.find((item: any) => item.id === payload.PermissionActionIdId);
        const created = {
          id: nextId(state.mappings), permissionSetId: permissionSet.id,
          permissionSetCode: permissionSet.permissionSetCode, permissionActionId: action.id,
          actionCode: action.actionCode,
        };
        state.mappings.push(created);
        return created;
      }
      if (listTitle === 'TSS_PermissionAssignments') {
        if (options.failAssignmentSource && payload.PrincipalKey === options.failAssignmentSource) {
          throw new Error('assignment restore failed');
        }
        const permissionSet = state.permissionSets.find((item: any) => item.id === payload.PermissionSetIdId);
        const created = {
          id: nextId(state.assignments), principalKey: payload.PrincipalKey,
          principalType: payload.PrincipalType, permissionSetId: permissionSet.id,
          permissionSetCode: permissionSet.permissionSetCode, dataScopeJson: payload.DataScopeJson,
          isActive: payload.IsActive === true,
        };
        state.assignments.push(created);
        return created;
      }
      return {};
    },
  };
};

const silentConsole = {
  log: jest.fn(),
  warn: jest.fn(),
  table: jest.fn(),
};

describe('migrate-tss-permissions ADM reconciliation', () => {
  it('defines the seven active ADM actions and keeps REP actions separate from ADM reconciliation', () => {
    const admActions = migration.MANIFEST.actions
      .filter((action: any) => action.category === 'ADM')
      .map((action: any) => action.code);

    expect(admActions).toEqual([
      'adm.employee.read', 'adm.employee.sync', 'adm.team.manage', 'adm.routing.manage',
      'adm.routing.evaluate', 'adm.manage_roles', 'adm.permission.view',
    ]);
    expect(migration.MANIFEST.expectedAdmActorMatrix.ADM_SYS_ADMIN.filter((action: string) => action.indexOf('adm.') === 0)).toEqual([
      'adm.employee.read', 'adm.employee.sync', 'adm.team.manage', 'adm.routing.manage',
      'adm.routing.evaluate', 'adm.manage_roles', 'adm.permission.view',
    ]);
    expect(migration.MANIFEST.expectedRepActorMatrix.ADM_SYS_ADMIN).toHaveLength(10);
  });

  it('plans removal only for obsolete ADM mappings while preserving legacy business mappings', () => {
    const plan = migration.buildMigrationPlan(migration.MANIFEST, createState(), {});
    const deletionKeys = plan.mappingsToDelete.map((mapping: any) => `${mapping.permissionSetCode}:${mapping.actionCode}`);

    expect(deletionKeys).toEqual(expect.arrayContaining([
      'ADM_SYS_ADMIN:ticket.read',
      'TKT_DISPATCHER:adm.employee.sync',
    ]));
    expect(deletionKeys).not.toContain('ADM_SYS_ADMIN:adm.employee.sync');
    expect(deletionKeys).not.toContain('TKT_DISPATCHER:ticket.read');
    expect(deletionKeys).not.toContain('MDM_PROJECT_OWNER:ticket.custom');
    expect(plan.legacyAdmActionsDetected.map((action: any) => action.actionCode)).toEqual(['adm.employee.view']);
  });

  it('reconciles only stale REP mappings in managed sets and preserves custom mappings', () => {
    const state = createState();
    const actionId = (code: string): number => state.actions.find((item: any) => item.actionCode === code).id;
    const setId = (code: string): number => state.permissionSets.find((item: any) => item.permissionSetCode === code).id;
    state.mappings.push(
      { id: 21, permissionSetId: setId('MDM_PROJECT_OWNER'), permissionSetCode: 'MDM_PROJECT_OWNER', permissionActionId: actionId('report.drill_down'), actionCode: 'report.drill_down' },
      { id: 22, permissionSetId: setId('REP_LEADERSHIP_VIEWER'), permissionSetCode: 'REP_LEADERSHIP_VIEWER', permissionActionId: actionId('report.drill_down'), actionCode: 'report.drill_down' },
      { id: 23, permissionSetId: setId('TKT_DISPATCHER'), permissionSetCode: 'TKT_DISPATCHER', permissionActionId: actionId('report.kpi.view'), actionCode: 'report.kpi.view' },
      { id: 24, permissionSetId: setId('MDM_PROJECT_OWNER'), permissionSetCode: 'MDM_PROJECT_OWNER', permissionActionId: actionId('ticket.custom'), actionCode: 'ticket.custom' },
    );

    const plan = migration.buildMigrationPlan(migration.MANIFEST, state, {});
    const deletionKeys = plan.repMappingsToDelete.map((mapping: any) => `${mapping.permissionSetCode}:${mapping.actionCode}`);

    expect(deletionKeys).toEqual(expect.arrayContaining([
      'MDM_PROJECT_OWNER:report.drill_down',
      'REP_LEADERSHIP_VIEWER:report.drill_down',
      'TKT_DISPATCHER:report.kpi.view',
    ]));
    expect(deletionKeys).not.toContain('MDM_PROJECT_OWNER:ticket.custom');
  });

  it('audits missing REP actor sets and requires explicit confirmation for System Admin All scope', async () => {
    const warnings = migration.auditRepActorAssignments([
      { isActive: true, principalType: 'User', principalKey: 'dispatcher@ctin.vn', permissionSetCode: 'ADM_COORDINATOR' },
      { isActive: true, principalType: 'User', principalKey: 'lead@ctin.vn', permissionSetCode: 'ADM_TEAM_LEAD' },
      { isActive: true, principalType: 'User', principalKey: 'covered@ctin.vn', permissionSetCode: 'ADM_COORDINATOR' },
      { isActive: true, principalType: 'User', principalKey: 'covered@ctin.vn', permissionSetCode: 'TKT_DISPATCHER' },
    ]);
    expect(warnings).toHaveLength(2);
    expect(warnings.join('\n')).toContain('dispatcher@ctin.vn');
    expect(warnings.join('\n')).toContain('lead@ctin.vn');

    const assignments = [{
      id: 101, isActive: true, principalKey: 'admin@ctin.vn', permissionSetCode: 'ADM_SYS_ADMIN',
      dataScopeJson: JSON.stringify({ scopeType: 'Team', keys: ['L1'] }),
    }];
    expect(migration.buildSystemAdminScopeNormalizationPlan(assignments)).toEqual([expect.objectContaining({
      id: 101, dataScopeJson: JSON.stringify({ scopeType: 'All' }),
    })]);
    await expect(migration.normalizeSystemAdminReportScope({ updateItem: jest.fn() }, assignments, {
      normalizeSystemAdminScope: true,
      confirmSystemAdminScope: 'WRONG',
    })).rejects.toThrow('GRANT_ADM_SYS_ADMIN_ALL_REPORT_SCOPE');
  });

  it('rejects duplicate SharePoint action and Permission Set codes', () => {
    const state = createState();
    state.actions.push({ ...state.actions[0], id: 999, actionCode: state.actions[0].actionCode.toUpperCase() });

    expect(() => migration.buildMigrationPlan(migration.MANIFEST, state, {})).toThrow('Duplicate ActionCode collision');
  });

  it('deletes mappings only when ADM reconciliation is explicitly enabled', async () => {
    const state = createState();
    const initialPlan = migration.buildMigrationPlan(migration.MANIFEST, state, {});
    const calls: string[] = [];
    const client = createClient(state, calls);

    const additiveResult = await migration.applyPlan(client, initialPlan, {
      rereadState: true,
      reconcileAdmMappings: false,
    });
    expect(additiveResult.success).toBe(true);
    expect(calls.some((call) => call.startsWith('delete:'))).toBe(false);

    const reconcilePlan = migration.buildMigrationPlan(migration.MANIFEST, state, {});
    const reconcileResult = await migration.applyPlan(client, reconcilePlan, {
      rereadState: true,
      reconcileAdmMappings: true,
    });
    expect(reconcileResult.completed.mappingsDeleted).toBeGreaterThan(0);
    expect(state.mappings.some((mapping: any) => mapping.permissionSetCode === 'ADM_SYS_ADMIN' && mapping.actionCode === 'ticket.read')).toBe(false);
    expect(state.mappings.some((mapping: any) => mapping.permissionSetCode === 'ADM_SYS_ADMIN' && mapping.actionCode === 'adm.employee.sync')).toBe(true);
    expect(state.mappings.some((mapping: any) => mapping.permissionSetCode === 'TKT_DISPATCHER' && mapping.actionCode === 'ticket.read')).toBe(true);
    expect(calls.findIndex((call) => call.startsWith('create:'))).toBeLessThan(calls.findIndex((call) => call.startsWith('delete:')));

    const idempotentPlan = migration.buildMigrationPlan(migration.MANIFEST, state, {});
    const idempotentResult = await migration.applyPlan(client, idempotentPlan, {
      rereadState: true,
      reconcileAdmMappings: true,
    });
    expect(idempotentResult.completed.mappingsCreated).toBe(0);
    expect(idempotentResult.completed.mappingsDeleted).toBe(0);
  });

  it('does not delete mappings when creation fails', async () => {
    const state = createState();
    const plan = migration.buildMigrationPlan(migration.MANIFEST, state, {});
    const deleteItem = jest.fn(async (): Promise<void> => undefined);
    const client = {
      ...createClient(state),
      createItem: async (): Promise<void> => { throw new Error('write failed'); },
      deleteItem,
    };

    const result = await migration.applyPlan(client, plan, {
      rereadState: true,
      reconcileAdmMappings: true,
    });
    expect(result.success).toBe(false);
    expect(deleteItem).not.toHaveBeenCalled();
  });

  it('blocks resetCatalog when an Assignment references a Permission Set scheduled for deletion', async () => {
    const state = createState();
    state.assignments = [{ id: 1, permissionSetId: state.permissionSets.find((item: any) => item.permissionSetCode === 'ADM_SYS_ADMIN').id }];
    const deleteItem = jest.fn(async (): Promise<void> => undefined);

    await expect(migration.resetCatalogData({ deleteItem }, migration.MANIFEST, state, {
      confirmReset: 'DELETE_TSS_PERMISSION_CATALOG',
    })).rejects.toThrow('existing Permission Assignments');
    expect(deleteItem).not.toHaveBeenCalled();
  });
});

describe('migrate-tss-permissions full reset', () => {
  beforeEach(() => {
    silentConsole.log.mockClear();
    silentConsole.warn.mockClear();
    silentConsole.table.mockClear();
  });

  it('previews all four lists without writes or backup download', async () => {
    const state = createFullResetState();
    const calls: string[] = [];
    const backupDownloadImpl = jest.fn();

    const result = await migration.migrateTssPermissions({
      fullReset: true,
      client: createFullResetClient(state, calls),
      consoleImpl: silentConsole,
      backupDownloadImpl,
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.applied).toBe(false);
    expect(result.fullResetPlan.summary).toMatchObject({
      actionsToRecycle: state.actions.length,
      permissionSetsToRecycle: state.permissionSets.length,
      mappingsToRecycle: state.mappings.length,
      assignmentsToRecycle: 4,
      assignmentsToRestore: 2,
      assignmentsSkipped: 1,
      assignmentsDeduplicated: 1,
      hasActiveUserSystemAdmin: true,
    });
    expect(calls).toEqual([]);
    expect(backupDownloadImpl).not.toHaveBeenCalled();
  });

  it('rejects an invalid confirmation before any SharePoint call', async () => {
    const client = { getListFields: jest.fn() };

    await expect(migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: 'WRONG',
      client,
      consoleImpl: silentConsole,
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    })).rejects.toThrow('confirmFullReset');
    expect(client.getListFields).not.toHaveBeenCalled();
  });

  it('recycles all RBAC rows, rebuilds only the manifest and restores valid assignments', async () => {
    const state = createFullResetState();
    const originalCounts = {
      actions: state.actions.length,
      permissionSets: state.permissionSets.length,
      mappings: state.mappings.length,
      assignments: state.assignments.length,
    };
    const calls: string[] = [];
    const backupDownloadImpl = jest.fn(async (): Promise<void> => undefined);

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      client: createFullResetClient(state, calls),
      consoleImpl: silentConsole,
      backupDownloadImpl,
      nowImpl: () => new Date('2026-08-02T10:20:30.000Z'),
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(true);
    expect(result.phase).toBe('completed');
    expect(result.backupFileName).toBe('tss-permissions-backup-20260802T102030Z.json');
    expect(result.completed.backedUp).toEqual(originalCounts);
    expect(backupDownloadImpl).toHaveBeenCalledTimes(1);
    expect(result.completed.assignmentsRestored).toBe(2);
    expect(result.completed.assignmentsSkipped).toBe(1);
    expect(result.completed.assignmentsDeduplicated).toBe(1);
    expect(result.verification).toMatchObject({
      success: true,
      actionsExact: true,
      permissionSetsExact: true,
      mappingsExact: true,
      assignmentsExact: true,
      hasActiveUserSystemAdmin: true,
      admMatrixMatches: true,
    });

    const recycleCalls = calls.filter((call) => call.startsWith('recycle:'));
    const recycleLists = recycleCalls.map((call) => call.split(':')[1]);
    expect(recycleLists).toEqual([
      ...Array(originalCounts.mappings).fill('TSS_PermissionSetActions'),
      ...Array(originalCounts.assignments).fill('TSS_PermissionAssignments'),
      ...Array(originalCounts.permissionSets).fill('TSS_PermissionSets'),
      ...Array(originalCounts.actions).fill('TSS_PermissionActions'),
    ]);
    expect(state.actions.map((item: any) => item.actionCode).sort())
      .toEqual(migration.MANIFEST.actions.map((item: any) => item.code).sort());
    expect(state.permissionSets.map((item: any) => item.permissionSetCode).sort())
      .toEqual(migration.MANIFEST.permissionSets.map((item: any) => item.code).sort());
    expect(state.permissionSets.some((item: any) => item.permissionSetCode === 'TL_L1')).toBe(false);
    expect(state.actions.some((item: any) => item.actionCode === 'adm.employee.view')).toBe(false);
    expect(state.actions.some((item: any) => item.actionCode === 'ticket.custom')).toBe(false);
    expect(state.assignments).toEqual(expect.arrayContaining([
      expect.objectContaining({ principalKey: 'minhnv@ctin.vn', permissionSetCode: 'ADM_SYS_ADMIN', isActive: true }),
      expect.objectContaining({ principalKey: 'lead@ctin.vn', permissionSetCode: 'TKT_TEAM_LEAD', isActive: false, dataScopeJson: '{"scopeType":"Own"}' }),
    ]));
  });

  it('stops before backup and recycle when no active User System Admin can be restored', async () => {
    const state = createFullResetState();
    state.assignments = state.assignments.filter((item: any) => item.permissionSetCode !== 'ADM_SYS_ADMIN');
    const calls: string[] = [];
    const backupDownloadImpl = jest.fn();

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      client: createFullResetClient(state, calls),
      consoleImpl: silentConsole,
      backupDownloadImpl,
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(false);
    expect(result.phase).toBe('preflight');
    expect(result.error).toContain('bootstrapAdminEmail');
    expect(calls).toEqual([]);
    expect(backupDownloadImpl).not.toHaveBeenCalled();
  });

  it('does not recycle anything when the backup download fails', async () => {
    const state = createFullResetState();
    const calls: string[] = [];

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      client: createFullResetClient(state, calls),
      consoleImpl: silentConsole,
      backupDownloadImpl: async (): Promise<void> => { throw new Error('backup failed'); },
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(false);
    expect(result.phase).toBe('backup');
    expect(result.error).toContain('backup failed');
    expect(calls).toEqual([]);
  });

  it('creates a bootstrap System Admin when the backup has no restorable active admin', async () => {
    const state = createFullResetState();
    state.assignments = state.assignments.filter((item: any) => item.permissionSetCode !== 'ADM_SYS_ADMIN');

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      bootstrapAdminEmail: 'bootstrap@ctin.vn',
      client: createFullResetClient(state),
      consoleImpl: silentConsole,
      backupDownloadImpl: jest.fn(),
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(true);
    expect(state.assignments).toEqual(expect.arrayContaining([
      expect.objectContaining({
        principalKey: 'bootstrap@ctin.vn',
        principalType: 'User',
        permissionSetCode: 'ADM_SYS_ADMIN',
        dataScopeJson: '{"scopeType":"All"}',
        isActive: true,
      }),
    ]));
  });

  it('stops before rebuild when recycling fails', async () => {
    const state = createFullResetState();
    const calls: string[] = [];

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      client: createFullResetClient(state, calls, { failRecycleList: 'TSS_PermissionAssignments' }),
      consoleImpl: silentConsole,
      backupDownloadImpl: jest.fn(),
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(false);
    expect(result.phase).toBe('recycle');
    expect(result.failedTarget).toEqual(expect.objectContaining({ listTitle: 'TSS_PermissionAssignments' }));
    expect(result.completed.lastRecycled).toEqual(expect.objectContaining({ listTitle: 'TSS_PermissionSetActions' }));
    expect(calls.some((call) => call === 'create:TSS_PermissionActions')).toBe(false);
  });

  it('does not restore assignments when rebuilding the catalog fails', async () => {
    const state = createFullResetState();
    const calls: string[] = [];

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      client: createFullResetClient(state, calls, { failCreateList: 'TSS_PermissionActions' }),
      consoleImpl: silentConsole,
      backupDownloadImpl: jest.fn(),
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(false);
    expect(result.phase).toBe('rebuild-catalog');
    expect(result.error).toContain('create failed for TSS_PermissionActions');
    expect(calls.some((call) => call === 'create:TSS_PermissionAssignments')).toBe(false);
  });

  it('continues restoring remaining assignments but fails final verification when one restore fails', async () => {
    const state = createFullResetState();

    const result = await migration.migrateTssPermissions({
      apply: true,
      fullReset: true,
      confirmFullReset: migration.FULL_RESET_CONFIRMATION,
      client: createFullResetClient(state, [], { failAssignmentSource: 'lead@ctin.vn' }),
      consoleImpl: silentConsole,
      backupDownloadImpl: jest.fn(),
      locationImpl: { origin: 'https://ctinhn.sharepoint.com' },
    });

    expect(result.success).toBe(false);
    expect(result.phase).toBe('verify');
    expect(result.assignmentRestoreFailures).toHaveLength(1);
    expect(state.assignments).toEqual(expect.arrayContaining([
      expect.objectContaining({ principalKey: 'minhnv@ctin.vn', permissionSetCode: 'ADM_SYS_ADMIN' }),
    ]));
  });
});
