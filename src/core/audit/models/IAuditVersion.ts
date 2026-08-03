export interface IAuditVersion {
  /** Label phiên bản SharePoint, ví dụ: "1.0", "2.0" */
  versionLabel: string;
  /** Thời điểm version được tạo */
  created: Date;
  /** Tên hiển thị của người thực hiện thay đổi */
  createdByName: string;
  /** UPN (email) của người thực hiện thay đổi */
  createdByEmail: string;
  /**
   * Snapshot toàn bộ field tại version này.
   * Key = internal field name, Value = giá trị string (null nếu trống).
   */
  fields: Record<string, string | null>;
}

export interface IAuditHistoryResult {
  listName: string;
  itemId: number;
  /** Sắp xếp giảm dần theo versionLabel (mới nhất trước). */
  versions: IAuditVersion[];
}
