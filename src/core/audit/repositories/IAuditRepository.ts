import { IAuditVersion } from '../models/IAuditVersion';

export interface IAuditRepository {
  /**
   * Lấy toàn bộ version history của một item SharePoint.
   * @param listName - Internal name của SharePoint list (ví dụ: "TSS_SupportTeams")
   * @param itemId - SharePoint item ID (số nguyên dương)
   * @returns Mảng IAuditVersion sắp xếp giảm dần (mới nhất trước).
   *          Trả về [] nếu item không tồn tại hoặc không có history.
   */
  getVersions(listName: string, itemId: number): Promise<IAuditVersion[]>;
}
