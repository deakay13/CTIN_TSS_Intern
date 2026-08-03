import { PERMISSION_ACTION_CODES, SYSTEM_ADMIN_SET_CODE } from '../constants';
import { EffectivePermissionEvaluator } from '../domain/evaluators';
import type {
  IM365GroupMembershipProvider,
  IPermissionPreviewPrincipal,
  IPermissionPreviewResult,
  ISupportTeamMembershipProvider,
  ITssUserDirectoryProvider,
  PermissionAssignment,
  PrincipalType,
} from '../domain/models';
import type {
  IPermissionActionRepository,
  IPermissionAssignmentRepository,
  IPermissionSetRepository,
} from '../repositories/interfaces';

export interface IPermissionPreviewRequest {
  viewerEmail: string;
  targetUpn: string;
  isSiteAdminFallback?: boolean;
}

export type PermissionPreviewErrorCode = 'FORBIDDEN' | 'TARGET_NOT_FOUND';

export class PermissionPreviewError extends Error {
  public constructor(public readonly code: PermissionPreviewErrorCode, message: string) {
    super(message);
    this.name = 'PermissionPreviewError';
  }
}

export class PermissionPreviewService {
  private readonly evaluator = new EffectivePermissionEvaluator();

  public constructor(
    private readonly actionRepository: Pick<IPermissionActionRepository, 'getActions'>,
    private readonly permissionSetRepository: Pick<IPermissionSetRepository, 'getPermissionSets'>,
    private readonly assignmentRepository: Pick<
      IPermissionAssignmentRepository,
      'getAllAssignments' | 'getAssignmentsByPrincipals' | 'getPreviewAssignments'
    >,
    private readonly userDirectoryProvider: ITssUserDirectoryProvider,
    private readonly teamMembershipProvider: ISupportTeamMembershipProvider,
    private readonly m365GroupMembershipProvider: IM365GroupMembershipProvider
  ) {}

  public async preview(request: IPermissionPreviewRequest): Promise<IPermissionPreviewResult> {
    const viewerEmail = request.viewerEmail.trim().toLowerCase();
    const [permissionSets, allAssignments, viewerAssignments] = await Promise.all([
      this.permissionSetRepository.getPermissionSets(),
      this.assignmentRepository.getAllAssignments(),
      this.assignmentRepository.getAssignmentsByPrincipals([viewerEmail]),
    ]);
    const hasActiveSystemAdminAssignment = this.hasActiveSystemAdminAssignment(allAssignments);
    const viewerAccess = this.evaluator.evaluate({
      actionCode: PERMISSION_ACTION_CODES.ADM_PERMISSION_VIEW,
      permissionSets,
      knownAssignments: viewerAssignments,
      m365ImpactAssignments: [],
      hasActiveSystemAdminAssignment,
      isSiteAdminFallback: request.isSiteAdminFallback === true,
    });

    if (viewerAccess.decision !== 'granted') {
      throw new PermissionPreviewError('FORBIDDEN', 'Bạn không có quyền xem trước phân quyền RBAC.');
    }

    const targetUpn = request.targetUpn.trim().toLowerCase();
    const targetUser = await this.userDirectoryProvider.findByUpn(targetUpn);
    if (!targetUser) {
      throw new PermissionPreviewError('TARGET_NOT_FOUND', 'Không tìm thấy tài khoản cần tra cứu.');
    }

    const [teams, m365Membership, actions] = await Promise.all([
      this.teamMembershipProvider.getActiveTeamsForUser(targetUser),
      this.m365GroupMembershipProvider.getGroupsForUser(targetUser),
      this.actionRepository.getActions(),
    ]);
    const knownPrincipalKeys = [targetUser.email].concat(teams.map((team) => team.key));
    const assignmentLoad = await this.assignmentRepository.getPreviewAssignments(knownPrincipalKeys);
    const coverageWarnings = m365Membership.status === 'unavailable'
      ? ['Chưa thể xác minh thành viên M365 Group do tenant chưa cấu hình quyền cần thiết.']
      : [];
    const m365ImpactAssignments = m365Membership.status === 'unavailable'
      ? assignmentLoad.activeM365Assignments
      : [];

    const principals: IPermissionPreviewPrincipal[] = [
      { type: 'User' as PrincipalType, key: targetUser.email, displayName: targetUser.displayName, status: targetUser.status },
    ].concat(teams);

    return {
      targetUser,
      principals,
      rows: actions.map((action) => {
        const evaluation = this.evaluator.evaluate({
          actionCode: action.actionCode,
          permissionSets,
          knownAssignments: assignmentLoad.knownPrincipalAssignments,
          m365ImpactAssignments,
          hasActiveSystemAdminAssignment,
          isSiteAdminFallback: false,
        });
        return { actionCode: action.actionCode, ...evaluation };
      }),
      coverageWarnings: targetUser.status === 'inactive'
        ? coverageWarnings.concat(['Tài khoản đang không hoạt động; kết quả chỉ phục vụ kiểm tra.'])
        : coverageWarnings,
    };
  }

  private hasActiveSystemAdminAssignment(assignments: PermissionAssignment[]): boolean {
    return assignments.some(
      (assignment) => assignment.isActive && assignment.permissionSetCode === SYSTEM_ADMIN_SET_CODE
    );
  }
}
