import {
  MdmAccessService,
  createDeniedMdmAccessSnapshot,
  MdmAuthorizationError,
} from "@features/supportCatalog/services/MdmAccessService";
import { MDM_PERMISSION_ACTION_CODES } from "@features/supportCatalog/constants";
import type { AuthorizationService } from "@features/supportAccess/services/AuthorizationService";
import type { ISupportTeamMembershipProvider, IEffectivePermissionEvaluation } from "@features/supportAccess/domain/models";

describe("MDM Access Service & Snapshot Unit Tests", () => {
  let mockAuthorizationService: jest.Mocked<AuthorizationService>;
  let mockTeamMembershipProvider: jest.Mocked<ISupportTeamMembershipProvider>;
  let service: MdmAccessService;

  beforeEach(() => {
    mockAuthorizationService = {
      evaluateActions: jest.fn(),
    } as unknown as jest.Mocked<AuthorizationService>;

    mockTeamMembershipProvider = {
      getActiveTeamsForUser: jest.fn(),
    } as unknown as jest.Mocked<ISupportTeamMembershipProvider>;

    service = new MdmAccessService(mockAuthorizationService, mockTeamMembershipProvider);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("MdmAccessSnapshot", () => {
    it("createDeniedMdmAccessSnapshot returns a snapshot with no access", () => {
      const denied = createDeniedMdmAccessSnapshot();
      expect(denied.hasAnyAccess).toBe(false);
      expect(denied.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE)).toBe(false);
    });

    it("throws MdmAuthorizationError when require() is called and permission is denied", () => {
      const denied = createDeniedMdmAccessSnapshot();
      expect(() => denied.require(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE))
        .toThrow(MdmAuthorizationError);
      
      try {
        denied.require(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
      } catch (error: any) {
        expect(error.name).toBe("MdmAuthorizationError");
        expect(error.code).toBe("FORBIDDEN");
        expect(error.actionCode).toBe(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
        expect(error.message).toContain(`Bạn không có quyền thực hiện thao tác '${MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE}'`);
      }
    });
  });

  describe("MdmAccessService.resolve()", () => {
    it("returns denied snapshot if userEmail is empty", async () => {
      const snapshot = await service.resolve("   ");
      expect(snapshot.hasAnyAccess).toBe(false);
      expect(mockTeamMembershipProvider.getActiveTeamsForUser).not.toHaveBeenCalled();
    });

    it("evaluates permissions successfully using team membership", async () => {
      mockTeamMembershipProvider.getActiveTeamsForUser.mockResolvedValue([
        { type: "SupportTeam", key: "TEAM_ADMIN", displayName: "Admin Team", status: "active" }
      ]);
      
      const evaluations: Record<string, IEffectivePermissionEvaluation> = {
        [MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE]: { decision: "granted", sources: [] } as unknown as IEffectivePermissionEvaluation,
        [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE]: { decision: "denied", sources: [] } as unknown as IEffectivePermissionEvaluation,
      };
      
      mockAuthorizationService.evaluateActions.mockResolvedValue(evaluations);

      const snapshot = await service.resolve("admin@ctin.vn", false);

      expect(mockTeamMembershipProvider.getActiveTeamsForUser).toHaveBeenCalledWith(
        expect.objectContaining({ email: "admin@ctin.vn" })
      );
      expect(mockAuthorizationService.evaluateActions).toHaveBeenCalledWith(
        expect.objectContaining({
          userEmail: "admin@ctin.vn",
          supportTeamKeys: ["TEAM_ADMIN"],
          isSiteAdminFallback: false,
        }),
        expect.any(Array) // MDM_PERMISSION_ACTION_CODE_LIST
      );

      expect(snapshot.hasAnyAccess).toBe(true);
      expect(snapshot.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE)).toBe(true);
      expect(snapshot.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE)).toBe(false);
      
      // require should not throw for granted permission
      expect(() => snapshot.require(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE)).not.toThrow();
    });

    it("evaluates permissions with site admin fallback", async () => {
      mockTeamMembershipProvider.getActiveTeamsForUser.mockResolvedValue([]);
      
      const evaluations: Record<string, IEffectivePermissionEvaluation> = {
        [MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE]: { decision: "granted", sources: [] } as unknown as IEffectivePermissionEvaluation,
      };
      
      mockAuthorizationService.evaluateActions.mockResolvedValue(evaluations);

      const snapshot = await service.resolve("admin@ctin.vn", true);
      expect(mockAuthorizationService.evaluateActions).toHaveBeenCalledWith(
        expect.objectContaining({ isSiteAdminFallback: true }),
        expect.any(Array)
      );
      
      expect(snapshot.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE)).toBe(true);
    });
  });
});
