import { IAuditVersion, IAuditVersionViewModel, IAuditFieldChange } from '../models/IAuditVersion';

export class AuditHistoryMapper {
  /**
   * Tính toán các thay đổi cho từng phiên bản.
   * Lưu ý: versions truyền vào phải đang sắp xếp mới nhất trước (descending).
   */
  public static computeVersionChanges(
    versions: IAuditVersion[],
    fieldDictionary?: Record<string, string>
  ): IAuditVersionViewModel[] {
    return versions.map((version, index) => {
      // Bản trước đó (cũ hơn) nằm ở index + 1
      const previousVersion = index + 1 < versions.length ? versions[index + 1] : null;
      const changes: IAuditFieldChange[] = [];

      const currentFields = version.fields || {};
      const previousFields = previousVersion ? (previousVersion.fields || {}) : {};

      // Thu thập tất cả các keys từ cả 2 bản
      const allKeys = new Set([...Object.keys(currentFields), ...Object.keys(previousFields)]);

      allKeys.forEach((key) => {
        let oldVal = previousFields[key] || null;
        let newVal = currentFields[key] || null;

        // Bỏ qua nếu giống nhau hoàn toàn
        if (oldVal === newVal) {
          return;
        }

        // Làm sạch ID trong Lookup/User (SharePoint định dạng "ID;#Value")
        if (oldVal && oldVal.includes(';#')) {
          oldVal = oldVal.split(';#')[1];
        }
        if (newVal && newVal.includes(';#')) {
          newVal = newVal.split(';#')[1];
        }

        // Nếu sau khi làm sạch mà vẫn giống nhau (hoặc rỗng) thì bỏ qua
        if (oldVal === newVal || (oldVal === '' && newVal === null) || (oldVal === null && newVal === '')) {
          return;
        }

        changes.push({
          fieldName: key,
          fieldLabel: fieldDictionary?.[key] || key,
          oldValue: oldVal,
          newValue: newVal,
        });
      });

      return {
        ...version,
        changes,
      };
    });
  }
}
