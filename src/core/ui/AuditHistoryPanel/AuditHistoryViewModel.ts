import { AuditService } from '../../audit/services/AuditService';
import { IAuditVersionViewModel } from '../../audit/models/IAuditVersion';
import { AuditHistoryMapper } from '../../audit/mappers/AuditHistoryMapper';

export class AuditHistoryViewModel {
  public isOpen: boolean = false;
  public isLoading: boolean = false;
  public versions: IAuditVersionViewModel[] = [];
  public errorMessage: string | null = null;
  public listName: string = '';
  public itemId: number = 0;
  public entityTitle: string = '';

  private auditService: AuditService;

  public constructor(auditService: AuditService) {
    this.auditService = auditService;
  }

  /**
   * Mở panel và tải lịch sử phiên bản của một mục.
   * @param listName - Internal name của danh sách SharePoint
   * @param itemId - SharePoint item ID
   * @param entityTitle - Tiêu đề hiển thị của đối tượng (tùy chọn)
   */
  public async open(
    listName: string,
    itemId: number,
    entityTitle?: string,
    fieldDictionary?: Record<string, string>
  ): Promise<void> {
    this.listName = listName;
    this.itemId = itemId;
    this.entityTitle = entityTitle ?? '';
    this.isOpen = true;
    this.isLoading = true;
    this.errorMessage = null;

    try {
      const result = await this.auditService.getAuditHistory(listName, itemId);
      this.versions = AuditHistoryMapper.computeVersionChanges(result.versions, fieldDictionary);
    } catch (err: any) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.versions = [];
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * Đóng panel và reset toàn bộ state về giá trị ban đầu.
   */
  public close(): void {
    this.isOpen = false;
    this.isLoading = false;
    this.versions = [];
    this.errorMessage = null;
    this.listName = '';
    this.itemId = 0;
    this.entityTitle = '';
  }
}
