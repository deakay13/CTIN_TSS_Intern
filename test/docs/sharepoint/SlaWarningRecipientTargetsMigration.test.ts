const migration = require("../../../scripts/sharepoint/migrate-sla-warning-recipient-targets.js");

describe("SLA warning recipient target migration", () => {
  it("maps existing actions to safe BA-aligned recipient defaults", () => {
    expect(migration.defaultTargets("Warn")).toEqual(["Assignee"]);
    expect(migration.defaultTargets("L2")).toEqual(["Assignee", "TeamLead"]);
    expect(migration.defaultTargets("Leadership")).toEqual(["Assignee", "TeamLead", "Leadership"]);
  });

  it("plans the new field, relaxes the legacy lookup, and backfills existing rows", () => {
    const plan = migration.buildMigrationPlan([
      { InternalName: "RecipientPermissionSets", TypeAsString: "LookupMulti", Required: true },
    ], [
      { Id: 1, ActionType: "Warn" },
      { Id: 2, ActionType: "Leadership" },
    ]);

    expect(plan).toEqual({
      createRecipientTargets: true,
      makeLegacyOptional: true,
      makeRecipientTargetsRequired: true,
      updates: [
        { id: 1, action: "Warn", recipientTargets: ["Assignee"] },
        { id: 2, action: "Leadership", recipientTargets: ["Assignee", "TeamLead", "Leadership"] },
      ],
    });
  });
});
