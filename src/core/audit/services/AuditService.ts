import { IAuditRepository } from "../repositories/IAuditRepository";
import { IAuditHistoryResult } from "../models/IAuditVersion";

export class AuditService {
  private repository: IAuditRepository;

  public constructor(repository: IAuditRepository) {
    this.repository = repository;
  }

  /**
   * Lấy lịch sử thay đổi của một mục SharePoint.
   * @param listName - Tên danh sách SharePoint
   * @param itemId - ID của mục
   * @returns IAuditHistoryResult chứa danh sách phiên bản.
   *          Nếu phiên bản <= 1, trả về versions: [] (empty state).
   */
  public async getAuditHistory(
    listName: string,
    itemId: number
  ): Promise<IAuditHistoryResult> {
    const rawVersions = await this.repository.getVersions(listName, itemId);

    if (!rawVersions || rawVersions.length === 0) {
      return {
        listName,
        itemId,
        versions: [],
      };
    }

    return {
      listName,
      itemId,
      versions: rawVersions,
    };
  }
}
