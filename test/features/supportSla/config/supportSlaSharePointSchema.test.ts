import {
  SLA_PHASE_ZERO_SCHEMA_DELTA,
  SLA_PHASE_ZERO_VERSIONING_REQUIREMENT,
} from "@features/supportSla/config/supportSlaSharePointSchema";

const column = (listTitle: string, internalName: string) =>
  SLA_PHASE_ZERO_SCHEMA_DELTA.find((item) =>
    item.listTitle === listTitle && item.internalName === internalName);

describe("SLA Phase 0 SharePoint schema contract", () => {
  it.each([
    ["SlaCode", true, true, true],
    ["EffectiveFrom", true, true, false],
    ["EffectiveTo", false, true, false],
    ["VersionSLA", false, false, false],
    ["SlaCodeVersion", false, false, false],
  ])("defines Required/Indexed/Unique for TSS_SLADefinitions.%s", (
    internalName,
    required,
    indexed,
    unique,
  ) => {
    expect(column("TSS_SLADefinitions", internalName)).toEqual(
      expect.objectContaining({ required, indexed, unique }),
    );
  });

  it.each([
    ["PolicyRevisionLabel", false, false, false],
    ["ResponseMinutesSnapshot", false, false, false],
    ["WorkaroundMinutesSnapshot", false, false, false],
    ["ResolutionMinutesSnapshot", false, false, false],
  ])("defines Required/Indexed/Unique for TSS_TicketSLA.%s", (
    internalName,
    required,
    indexed,
    unique,
  ) => {
    expect(column("TSS_TicketSLA", internalName)).toEqual(
      expect.objectContaining({ required, indexed, unique }),
    );
  });

  it("uses major SharePoint VersionLabel revisions on a stable item", () => {
    expect(SLA_PHASE_ZERO_VERSIONING_REQUIREMENT).toEqual({
      listTitle: "TSS_SLADefinitions",
      enableVersioning: true,
      enableMinorVersions: false,
      revisionSource: "VersionLabel",
      updateStrategy: "StableItemWithEtag",
    });
  });

  it("does not bring deferred employee/calendar snapshot columns into Phase 0", () => {
    const names = SLA_PHASE_ZERO_SCHEMA_DELTA.map((item) => item.internalName);
    expect(names).not.toContain("PolicyCode");
    expect(names).not.toEqual(expect.arrayContaining([
      "CalendarIdSnapshot",
      "CalendarRevisionLabel",
      "CalendarTimeZone",
      "CalendarPeriodsSnapshot",
      "EmployeeId",
    ]));
  });
});
