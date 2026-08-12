import { resolveSlaActorAccess } from "@features/supportSla";
import { SLA_PERMISSION_ACTION_CODES } from "@features/supportSla/constants";
import type { ISlaRuntimeAccess } from "@features/supportSla/models/ISlaRuntimeAccess";

const access = (
  permissionSetCodes: string[],
  granted: string[],
): ISlaRuntimeAccess => ({
  context: { userEmail: "actor@example.test", m365GroupIds: [], supportTeamKeys: [] },
  evaluations: {},
  permissionSetCodes,
  can: (actionCode) => granted.indexOf(actionCode) >= 0,
});

describe("SlaActorAccessPolicy", () => {
  it("derives the workflow role from effective action grants, not set-name literals", () => {
    const result = resolveSlaActorAccess(access(
      ["TKT_DISPATCHER"],
      [SLA_PERMISSION_ACTION_CODES.catalogManage],
    ));

    expect(result.role).toBe("SlaAdmin");
    expect(result.canManageCatalog).toBe(true);
  });

  it("keeps an engineer request-only after the action split", () => {
    const result = resolveSlaActorAccess(access(
      ["TKT_SUPPORT_ENGINEER"],
      [SLA_PERMISSION_ACTION_CODES.ticketOperate, SLA_PERMISSION_ACTION_CODES.legacyTicketPause],
    ));

    expect(result.role).toBe("SupportEngineer");
    expect(result.canOperateSla).toBe(true);
    expect(result.canApprovePause).toBe(false);
    expect(result.canResumeSla).toBe(false);
    expect(result.canRecalculateSla).toBe(false);
  });

  it("gives a Team Lead only the explicit approval capabilities", () => {
    const result = resolveSlaActorAccess(access(
      ["TKT_TEAM_LEAD"],
      [
        SLA_PERMISSION_ACTION_CODES.ticketOperate,
        SLA_PERMISSION_ACTION_CODES.pauseApprove,
        SLA_PERMISSION_ACTION_CODES.pauseReject,
        SLA_PERMISSION_ACTION_CODES.resume,
        SLA_PERMISSION_ACTION_CODES.recalculate,
      ],
    ));

    expect(result.role).toBe("TeamLead");
    expect(result.canApprovePause).toBe(true);
    expect(result.canRejectPause).toBe(true);
    expect(result.canResumeSla).toBe(true);
    expect(result.canRecalculateSla).toBe(true);
  });
});
