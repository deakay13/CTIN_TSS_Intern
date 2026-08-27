const migration = require('../../../../.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-team-scope-specialization-choice.js');

export {};

const compliantState = () => ({
  listExists: true,
  fieldExists: true,
  fieldType: 'Choice',
  choices: [...migration.REQUIRED_SCOPE_CHOICES],
  enableVersioning: true,
});

describe('ADM Team Scope Specialization migration contract', () => {
  test('pins the migration boundary and required choices', () => {
    expect(migration.TEAM_SCOPE_SPECIALIZATION_MIGRATION_ID)
      .toBe('20260825-adm-team-scope-specialization-v1');
    expect(migration.APPLY_CONFIRMATION)
      .toBe('APPLY_20260825_ADM_TEAM_SCOPE_SPECIALIZATION_V1');
    expect(migration.REQUIRED_SCOPE_CHOICES).toEqual([
      'Project', 'Customer', 'Technology', 'Specialization',
      'Region', 'SLA', 'Severity', 'Default',
    ]);
    expect(JSON.stringify(migration.MIGRATION_BOUNDARY)).not.toMatch(/TSS_Tickets/);
  });

  test('plans only the missing Specialization choice', () => {
    const plan = migration.buildTeamScopeMigrationPlan({
      ...compliantState(),
      choices: ['Project', 'Customer', 'Technology', 'Region', 'SLA', 'Severity', 'Default'],
    });

    expect(plan).toMatchObject({
      conflicts: [],
      operations: [{
        kind: 'append-choice',
        value: 'Specialization',
        nextChoices: [
          'Project', 'Customer', 'Technology', 'Region',
          'SLA', 'Severity', 'Default', 'Specialization',
        ],
      }],
    });
  });

  test('preserves compatible unknown legacy choices and enables versioning additively', () => {
    const plan = migration.buildTeamScopeMigrationPlan({
      ...compliantState(),
      choices: ['Project', 'Customer', 'Technology', 'Region', 'SLA', 'Severity', 'Default', 'LegacyScope'],
      enableVersioning: false,
    });

    expect(plan.conflicts).toEqual([]);
    expect(plan.operations).toEqual([
      expect.objectContaining({
        kind: 'append-choice',
        nextChoices: expect.arrayContaining(['LegacyScope', 'Specialization']),
      }),
      { kind: 'enable-versioning', value: true },
    ]);
  });

  test.each([
    [{ ...compliantState(), listExists: false }, 'missing-list'],
    [{ ...compliantState(), fieldExists: false }, 'missing-field'],
    [{ ...compliantState(), fieldType: 'Text' }, 'incompatible-field-type'],
    [{ ...compliantState(), choices: ['Project', 'Technology', 'Region', 'SLA', 'Severity', 'Default'] }, 'missing-existing-contract-choice'],
  ])('stops for incompatible state %#', (state, reason) => {
    expect(migration.buildTeamScopeMigrationPlan(state).conflicts)
      .toContainEqual(expect.objectContaining({ reason }));
  });

  test('is a no-op for compliant metadata', () => {
    const plan = migration.buildTeamScopeMigrationPlan(compliantState());
    expect(plan).toMatchObject({ operations: [], conflicts: [], alreadyCompliant: true });
  });
});

describe('ADM Team Scope Specialization migration execution', () => {
  test('dry-run reads metadata without issuing a write', async () => {
    const client = {
      readState: jest.fn(async () => ({
        ...compliantState(),
        choices: ['Project', 'Customer', 'Technology', 'Region', 'SLA', 'Severity', 'Default'],
      })),
      updateChoices: jest.fn(),
      enableVersioning: jest.fn(),
    };

    const result = await migration.migrateTeamScopeSpecializationChoice({ client });

    expect(result).toMatchObject({ applied: false, dryRun: true, alreadyCompliant: false });
    expect(client.updateChoices).not.toHaveBeenCalled();
    expect(client.enableVersioning).not.toHaveBeenCalled();
  });

  test('requires the exact confirmation before any write', async () => {
    const client = {
      readState: jest.fn(async () => compliantState()),
      updateChoices: jest.fn(),
      enableVersioning: jest.fn(),
    };

    await expect(migration.migrateTeamScopeSpecializationChoice({
      apply: true,
      confirm: 'WRONG',
      client,
    })).rejects.toThrow('ADM_TEAM_SCOPE_SPECIALIZATION_CONFIRMATION_REQUIRED');

    expect(client.readState).not.toHaveBeenCalled();
    expect(client.updateChoices).not.toHaveBeenCalled();
  });

  test('applies additive operations and verifies a final no-op', async () => {
    let state = {
      ...compliantState(),
      choices: ['Project', 'Customer', 'Technology', 'Region', 'SLA', 'Severity', 'Default'],
      enableVersioning: false,
    };
    const client = {
      readState: jest.fn(async () => ({ ...state, choices: [...state.choices] })),
      updateChoices: jest.fn(async (choices: string[]) => {
        state = { ...state, choices: [...choices] };
      }),
      enableVersioning: jest.fn(async () => {
        state = { ...state, enableVersioning: true };
      }),
    };

    const result = await migration.migrateTeamScopeSpecializationChoice({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      client,
    });

    expect(client.updateChoices).toHaveBeenCalledWith(expect.arrayContaining(['Specialization']));
    expect(client.enableVersioning).toHaveBeenCalledTimes(1);
    expect(result.verificationPlan).toMatchObject({
      operations: [], conflicts: [], alreadyCompliant: true,
    });
  });
});
