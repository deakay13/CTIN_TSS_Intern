const migration = require('../../../../.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-team-scope-domain-routing-choice.js');

export {};

const [SITE_A, SITE_B] = migration.SITE_URLS;

const compliantChoices = () => [
  'Project', 'Customer', 'Technology', 'Specialization', 'DomainRouting',
  'Region', 'SLA', 'Severity', 'Default',
];

const legacyOnlyChoices = () => [
  'Project', 'Customer', 'Technology', 'Region', 'SLA', 'Severity', 'Default',
];

function makeClient(initialChoices: string[]) {
  let choices = [...initialChoices];
  return {
    readState: jest.fn(async () => ({ listExists: true, fieldExists: true, fieldType: 'Choice', choices: [...choices] })),
    updateChoices: jest.fn(async (nextChoices: string[]) => { choices = [...nextChoices]; }),
  };
}

describe('ADM Team Scope Technical (DomainRouting/Specialization) migration contract', () => {
  test('pins the migration boundary and both fixed sites', () => {
    expect(migration.MIGRATION_ID).toBe('20260907-adm-team-scope-technical-granularity-v1');
    expect(migration.APPLY_CONFIRMATION).toBe('APPLY_20260907_ADM_TEAM_SCOPE_TECHNICAL_BOTH_SITES');
    expect(migration.SITE_URLS).toEqual([
      'https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat',
      'https://ctinhn.sharepoint.com/sites/TestSite',
    ]);
    expect(migration.NEW_TECHNICAL_CHOICES).toEqual(['Specialization', 'DomainRouting']);
  });

  test('plans only the missing technical choices while preserving legacy Domain', () => {
    const plan = migration.buildSitePlan(SITE_A, {
      listExists: true, fieldExists: true, fieldType: 'Choice',
      choices: [...legacyOnlyChoices(), 'Domain'],
    });

    expect(plan.conflicts).toEqual([]);
    expect(plan.operations).toEqual([{
      kind: 'append-choices',
      values: ['Specialization', 'DomainRouting'],
      nextChoices: [...legacyOnlyChoices(), 'Domain', 'Specialization', 'DomainRouting'],
    }]);
  });

  test('plans only DomainRouting when Specialization is already migrated', () => {
    const plan = migration.buildSitePlan(SITE_A, {
      listExists: true, fieldExists: true, fieldType: 'Choice',
      choices: [...legacyOnlyChoices(), 'Specialization'],
    });

    expect(plan.operations).toEqual([{
      kind: 'append-choices',
      values: ['DomainRouting'],
      nextChoices: [...legacyOnlyChoices(), 'Specialization', 'DomainRouting'],
    }]);
  });

  test.each([
    [{ listExists: false }, 'missing-list'],
    [{ listExists: true, fieldExists: false }, 'missing-field'],
    [{ listExists: true, fieldExists: true, fieldType: 'Text', choices: [] }, 'incompatible-field-type'],
    [{ listExists: true, fieldExists: true, fieldType: 'Choice', choices: ['Project'] }, 'missing-existing-contract-choice'],
  ])('stops for incompatible state %#', (state, reason) => {
    expect(migration.buildSitePlan(SITE_A, state).conflicts).toContainEqual(expect.objectContaining({ reason }));
  });

  test('is fully compliant/no-op when both choices already exist', () => {
    const plan = migration.buildSitePlan(SITE_A, {
      listExists: true, fieldExists: true, fieldType: 'Choice', choices: compliantChoices(),
    });
    expect(plan).toMatchObject({ operations: [], conflicts: [], alreadyCompliant: true });
  });
});

describe('ADM Team Scope Technical migration execution across both sites', () => {
  const latestReport = () => {
    const descriptor = Object.getOwnPropertyDescriptor(global, 'document');
    Object.defineProperty(global, 'document', { configurable: true, value: undefined });
    try { return JSON.parse(migration.downloadAdmTeamScopeTechnicalReport()); }
    finally {
      if (descriptor) Object.defineProperty(global, 'document', descriptor);
      else delete (global as any).document;
    }
  };

  test('retains the current partial apply report when the second site fails', async () => {
    const clients = { [SITE_A]: makeClient(legacyOnlyChoices()), [SITE_B]: makeClient(legacyOnlyChoices()) };
    await migration.migrateAdmTeamScopeTechnicalBothSites({ clients });
    clients[SITE_B].updateChoices.mockRejectedValueOnce(new Error('second site unavailable'));

    await expect(migration.migrateAdmTeamScopeTechnicalBothSites({
      clients, apply: true, confirm: migration.APPLY_CONFIRMATION,
    })).rejects.toMatchObject({ report: { complete: false, applied: true, dryRun: false } });

    const report = latestReport();
    expect(report).toMatchObject({ complete: false, applied: true, dryRun: false, writeOutcomeUnknown: true });
    expect(report.sites[0]).toMatchObject({ siteUrl: SITE_A, applied: true, verified: true, status: 'verified' });
    expect(report.sites[1]).toMatchObject({ siteUrl: SITE_B, applied: false, verified: false, status: 'failed', error: 'second site unavailable' });
  });

  test('records both preflight plans and no writes when a dry-run finds a conflict', async () => {
    const clients = { [SITE_A]: makeClient(legacyOnlyChoices()), [SITE_B]: makeClient(['Project']) };
    await expect(migration.migrateAdmTeamScopeTechnicalBothSites({ clients })).rejects.toThrow('SCHEMA_CONFLICT');
    const report = latestReport();
    expect(report).toMatchObject({ dryRun: true, complete: false, applied: false });
    expect(report.sites[0].plan.operations).toHaveLength(1);
    expect(report.sites[1].plan.conflicts).not.toHaveLength(0);
    expect(clients[SITE_A].updateChoices).not.toHaveBeenCalled();
    expect(clients[SITE_B].updateChoices).not.toHaveBeenCalled();
  });

  test('retains the preflight read error without reusing the previous report', async () => {
    const clients = { [SITE_A]: makeClient(compliantChoices()), [SITE_B]: makeClient(compliantChoices()) };
    await migration.migrateAdmTeamScopeTechnicalBothSites({ clients });
    clients[SITE_B].readState.mockRejectedValueOnce(new Error('read failed'));
    await expect(migration.migrateAdmTeamScopeTechnicalBothSites({ clients })).rejects.toThrow('read failed');
    expect(latestReport()).toMatchObject({ complete: false, error: 'read failed', sites: [
      { siteUrl: SITE_A, status: 'already-compliant' }, { siteUrl: SITE_B, status: 'failed', error: 'read failed' },
    ] });
  });

  test.each(['missing-new-choice', 'missing-preserved-choice'])('reports failed verification: %s', async (failure) => {
    const clients = { [SITE_A]: makeClient([...legacyOnlyChoices(), 'Domain']), [SITE_B]: makeClient(legacyOnlyChoices()) };
    clients[SITE_A].readState.mockResolvedValueOnce({
      listExists: true, fieldExists: true, fieldType: 'Choice', choices: [...legacyOnlyChoices(), 'Domain'],
    }).mockResolvedValueOnce({
      listExists: true, fieldExists: true, fieldType: 'Choice',
      choices: failure === 'missing-new-choice' ? legacyOnlyChoices() : compliantChoices(),
    });
    await expect(migration.migrateAdmTeamScopeTechnicalBothSites({
      clients, apply: true, confirm: migration.APPLY_CONFIRMATION,
    })).rejects.toThrow('VERIFICATION_FAILED');
    expect(latestReport()).toMatchObject({ complete: false, applied: true, sites: [
      { siteUrl: SITE_A, applied: true, verified: false, status: 'failed' },
      { siteUrl: SITE_B, applied: false, verified: false, status: 'planned' },
    ] });
    expect(clients[SITE_B].updateChoices).not.toHaveBeenCalled();
  });

  test('dry-run reads both sites without writing to either', async () => {
    const clients = {
      [SITE_A]: makeClient(legacyOnlyChoices()),
      [SITE_B]: makeClient(legacyOnlyChoices()),
    };

    const report = await migration.migrateAdmTeamScopeTechnicalBothSites({ clients });

    expect(report).toMatchObject({ applied: false, dryRun: true, alreadyCompliant: false });
    expect(report.sites).toHaveLength(2);
    expect(clients[SITE_A].updateChoices).not.toHaveBeenCalled();
    expect(clients[SITE_B].updateChoices).not.toHaveBeenCalled();
  });

  test('preflights all sites and refuses any write when one site conflicts', async () => {
    const clients = {
      [SITE_A]: makeClient(legacyOnlyChoices()),
      [SITE_B]: { readState: jest.fn(async () => ({ listExists: false })), updateChoices: jest.fn() },
    };

    await expect(migration.migrateAdmTeamScopeTechnicalBothSites({
      apply: true, confirm: migration.APPLY_CONFIRMATION, clients,
    })).rejects.toThrow('ADM_TEAM_SCOPE_TECHNICAL_SCHEMA_CONFLICT');

    expect(clients[SITE_A].updateChoices).not.toHaveBeenCalled();
    expect(clients[SITE_B].updateChoices).not.toHaveBeenCalled();
  });

  test('requires the exact confirmation before any write', async () => {
    const clients = { [SITE_A]: makeClient(legacyOnlyChoices()), [SITE_B]: makeClient(legacyOnlyChoices()) };

    await expect(migration.migrateAdmTeamScopeTechnicalBothSites({
      apply: true, confirm: 'WRONG', clients,
    })).rejects.toThrow('ADM_TEAM_SCOPE_TECHNICAL_CONFIRMATION_REQUIRED');

    expect(clients[SITE_A].updateChoices).not.toHaveBeenCalled();
  });

  test('applies missing choices per site, preserves other choices, and verifies a final no-op', async () => {
    const clients = {
      [SITE_A]: makeClient([...legacyOnlyChoices(), 'Domain']),
      [SITE_B]: makeClient(legacyOnlyChoices()),
    };

    const report = await migration.migrateAdmTeamScopeTechnicalBothSites({
      apply: true, confirm: migration.APPLY_CONFIRMATION, clients,
    });

    expect(report.applied).toBe(true);
    expect(clients[SITE_A].updateChoices).toHaveBeenCalledWith(expect.arrayContaining(['Domain', 'Specialization', 'DomainRouting']));
    expect(clients[SITE_B].updateChoices).toHaveBeenCalledWith(expect.arrayContaining(['Specialization', 'DomainRouting']));
    report.sites.forEach((site: any) => {
      expect(site.verificationPlan).toMatchObject({ operations: [], conflicts: [], alreadyCompliant: true });
    });
  });

  test('a second run after applying is idempotent (no further writes)', async () => {
    const clients = { [SITE_A]: makeClient(legacyOnlyChoices()), [SITE_B]: makeClient(legacyOnlyChoices()) };

    await migration.migrateAdmTeamScopeTechnicalBothSites({ apply: true, confirm: migration.APPLY_CONFIRMATION, clients });
    clients[SITE_A].updateChoices.mockClear();
    clients[SITE_B].updateChoices.mockClear();

    const secondReport = await migration.migrateAdmTeamScopeTechnicalBothSites({
      apply: true, confirm: migration.APPLY_CONFIRMATION, clients,
    });

    expect(secondReport).toMatchObject({ applied: false, alreadyCompliant: true });
    expect(clients[SITE_A].updateChoices).not.toHaveBeenCalled();
    expect(clients[SITE_B].updateChoices).not.toHaveBeenCalled();
  });

  test('produces a downloadable JSON report in a non-browser environment', async () => {
    const clients = { [SITE_A]: makeClient(legacyOnlyChoices()), [SITE_B]: makeClient(legacyOnlyChoices()) };
    const report = await migration.migrateAdmTeamScopeTechnicalBothSites({ clients });

    const documentDescriptor = Object.getOwnPropertyDescriptor(global, 'document');
    Object.defineProperty(global, 'document', { configurable: true, value: undefined });
    try {
      const json = migration.downloadAdmTeamScopeTechnicalReport(report);
      expect(JSON.parse(json)).toMatchObject({ migrationId: migration.MIGRATION_ID });
    } finally {
      if (documentDescriptor) Object.defineProperty(global, 'document', documentDescriptor);
      else delete (global as any).document;
    }
  });
});
