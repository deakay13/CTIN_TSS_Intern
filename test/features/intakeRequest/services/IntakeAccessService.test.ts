import { IntakeAccessService, createDeniedIntakeAccessSnapshot } from '../../../../src/features/intakeRequest/services/IntakeAccessService';
import { INTAKE_PERMISSION_ACTION_CODES } from '../../../../src/features/intakeRequest/constants';
import type { AuthorizationService } from '@features/supportAccess/services/AuthorizationService';
import type { ISupportTeamMembershipProvider, IEffectivePermissionEvaluation } from '@features/supportAccess/domain/models';

describe('IntakeAccessService', () => {
  let authorizationServiceMock: jest.Mocked<AuthorizationService>;
  let teamMembershipProviderMock: jest.Mocked<ISupportTeamMembershipProvider>;
  let service: IntakeAccessService;

  beforeEach(() => {
    authorizationServiceMock = {
      evaluateActions: jest.fn(),
    } as unknown as jest.Mocked<AuthorizationService>;

    teamMembershipProviderMock = {
      getActiveTeamsForUser: jest.fn(),
    } as unknown as jest.Mocked<ISupportTeamMembershipProvider>;

    service = new IntakeAccessService(authorizationServiceMock, teamMembershipProviderMock);
  });

  describe('resolve', () => {
    it('returns denied snapshot when email is empty', async () => {
      const snapshot = await service.resolve('   ');
      expect(snapshot.hasAnyAccess).toBe(false);
      expect(snapshot.can(INTAKE_PERMISSION_ACTION_CODES.INTAKE_READ)).toBe(false);
      expect(authorizationServiceMock.evaluateActions).not.toHaveBeenCalled();
    });

    it('resolves permissions from authorization service', async () => {
      teamMembershipProviderMock.getActiveTeamsForUser.mockResolvedValue([
        { key: 'team1', name: 'Team 1', role: 'member' } as any,
      ]);

      authorizationServiceMock.evaluateActions.mockResolvedValue({
        [INTAKE_PERMISSION_ACTION_CODES.INTAKE_READ]: { decision: 'granted' } as IEffectivePermissionEvaluation,
        [INTAKE_PERMISSION_ACTION_CODES.INTAKE_CREATE]: { decision: 'denied' } as IEffectivePermissionEvaluation,
      });

      const snapshot = await service.resolve('test@ctin.vn');
      
      expect(snapshot.hasAnyAccess).toBe(true);
      expect(snapshot.can(INTAKE_PERMISSION_ACTION_CODES.INTAKE_READ)).toBe(true);
      expect(snapshot.can(INTAKE_PERMISSION_ACTION_CODES.INTAKE_CREATE)).toBe(false);
      expect(snapshot.context.userEmail).toBe('test@ctin.vn');
      expect(snapshot.context.supportTeamKeys).toEqual(['team1']);
    });

    it('throws error when requiring denied action', async () => {
      teamMembershipProviderMock.getActiveTeamsForUser.mockResolvedValue([]);
      authorizationServiceMock.evaluateActions.mockResolvedValue({
        [INTAKE_PERMISSION_ACTION_CODES.INTAKE_CREATE]: { decision: 'denied' } as IEffectivePermissionEvaluation,
      });

      const snapshot = await service.resolve('test@ctin.vn');
      
      expect(() => snapshot.require(INTAKE_PERMISSION_ACTION_CODES.INTAKE_CREATE)).toThrow(/Bạn không có quyền/);
    });
  });

  describe('createDeniedIntakeAccessSnapshot', () => {
    it('returns a snapshot with no access', () => {
      const snapshot = createDeniedIntakeAccessSnapshot();
      expect(snapshot.hasAnyAccess).toBe(false);
      expect(snapshot.can(INTAKE_PERMISSION_ACTION_CODES.INTAKE_READ)).toBe(false);
      expect(() => snapshot.require(INTAKE_PERMISSION_ACTION_CODES.INTAKE_READ)).toThrow();
    });
  });
});
