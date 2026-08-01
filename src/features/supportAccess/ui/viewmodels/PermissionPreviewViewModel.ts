import { AuthorizationService } from '../../services';
import { EffectiveDataScopeExpression, IAuthorizationPrincipalContext } from '../../domain/models';
import { PERMISSION_ACTION_CODES } from '../../constants';

export class PermissionPreviewViewModel {
  public targetUserEmail: string = '';
  public isLoading: boolean = false;
  public actionScopes: Record<string, EffectiveDataScopeExpression> = {};

  constructor(private authService: AuthorizationService) {}

  public async loadUserPreview(
    email: string,
    m365GroupIds: string[] = [],
    supportTeamKeys: string[] = []
  ): Promise<void> {
    this.targetUserEmail = email;
    this.isLoading = true;

    try {
      const actions = [
        PERMISSION_ACTION_CODES.TICKET_READ,
        PERMISSION_ACTION_CODES.TICKET_CREATE,
        PERMISSION_ACTION_CODES.TICKET_ASSIGN,
        PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES
      ];
      const results: Record<string, EffectiveDataScopeExpression> = {};
      const context: IAuthorizationPrincipalContext = {
        userEmail: email,
        m365GroupIds,
        supportTeamKeys,
      };

      for (const code of actions) {
        results[code] = await this.authService.getEffectiveDataScope(context, code);
      }


      this.actionScopes = results;
    } finally {
      this.isLoading = false;
    }
  }
}
