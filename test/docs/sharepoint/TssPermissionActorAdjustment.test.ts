const migration = require("../../../.docs/knowledge/sharepoint/migrate-tss-permissions.js");

describe("SLA actor RBAC adjustment", () => {
  it("keeps the actor manifest valid and separates engineer from approver actions", () => {
    const manifest = migration.ACTOR_RBAC_MANIFEST;
    const validation = migration.validateManifest(manifest);
    const engineer = manifest.permissionSets.find((set: any) => set.code === "TKT_SUPPORT_ENGINEER");
    const teamLead = manifest.permissionSets.find((set: any) => set.code === "TKT_TEAM_LEAD");
    const manager = manifest.permissionSets.find((set: any) => set.code === "SLA_MANAGER");

    expect(validation.valid).toBe(true);
    expect(engineer.actions).toContain("sla.ticket.pause.request");
    expect(engineer.actions).not.toContain("sla.ticket.pause.approve");
    expect(engineer.actions).not.toContain("sla.ticket.resume");
    expect(engineer.actions).not.toContain("sla.ticket.recalculate");
    expect(teamLead.actions).toEqual(expect.arrayContaining([
      "sla.ticket.pause.request",
      "sla.ticket.pause.approve",
      "sla.ticket.pause.reject",
      "sla.ticket.resume",
      "sla.ticket.recalculate",
    ]));
    expect(manager.actions).toEqual(expect.arrayContaining([
      "sla.definition.manage",
      "sla.mapping.manage",
      "sla.ticket.pause.approve",
    ]));
  });

  it("reports assignment and mapping anomalies without changing state", () => {
    const state = {
      actions: [{ id: 1, actionCode: "sla.ticket.pause.request" }],
      permissionSets: [{ id: 10, permissionSetCode: "TKT_SUPPORT_ENGINEER" }],
      mappings: [{ id: 20, permissionSetId: 10, permissionSetCode: "TKT_SUPPORT_ENGINEER", permissionActionId: 999, actionCode: "sla.unknown" }],
      assignments: [{
        id: 30,
        principalKey: "user@example.test",
        principalType: "Choice 1",
        permissionSetId: 999,
        permissionSetCode: "MISSING",
        dataScopeJson: "not-json",
        dataScopeValid: false,
        isActive: true,
      }],
    };

    const report = migration.buildAuditReport(state, { warnings: [] });

    expect(report.readOnly).toBe(true);
    expect(report.counts.assignments).toBe(1);
    expect(report.anomalies.orphanMappings).toHaveLength(1);
    expect(report.anomalies.orphanAssignments).toHaveLength(1);
    expect(report.anomalies.invalidAssignments).toHaveLength(1);
  });
});
