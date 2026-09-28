import type { IPermissionPreviewResult } from '../../domain/models';
import { PermissionPreviewError, PermissionPreviewService } from '../../services';
import { toSupportDataAccessMessage } from '@features/supportCore';

export class PermissionPreviewViewModel {
  public targetUserEmail: string = '';
  public isLoading: boolean = false;
  public result: IPermissionPreviewResult | null = null;
  public errorMessage: string | undefined;
  public errorCode: string | undefined;

  public constructor(private readonly previewService: Pick<PermissionPreviewService, 'preview'>) {}

  public async loadUserPreview(targetUpn: string, viewerEmail: string, isSiteAdminFallback?: boolean): Promise<void> {
    this.targetUserEmail = targetUpn.trim();
    this.errorMessage = undefined;
    this.errorCode = undefined;
    this.isLoading = true;

    try {
      this.result = await this.previewService.preview({
        viewerEmail,
        targetUpn: this.targetUserEmail,
        isSiteAdminFallback,
      });
    } catch (error) {
      this.errorMessage = toSupportDataAccessMessage(
        error,
        'Không thể tải dữ liệu phân quyền.',
        'Ma trận phân quyền',
      );
      this.errorCode = error instanceof PermissionPreviewError ? error.code : 'UNKNOWN';
    } finally {
      this.isLoading = false;
    }
  }
}
