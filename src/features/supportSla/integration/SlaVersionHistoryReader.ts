import type { IAuditVersionViewModel } from "@core/audit/models/IAuditVersion";
import { AuditHistoryMapper } from "@core/audit/mappers/AuditHistoryMapper";
import type { AuditService } from "@core/audit/services/AuditService";
import { ENV_TSS_SLA_DEFINITIONS_LIST_TITLE } from "@config/EnvConfig";

const SLA_FIELD_LABELS: Readonly<Record<string, string>> = {
  SlaCode: "Mã SLA",
  SeverityId: "Mức độ",
  CalendarId: "Lịch chính sách",
  ResponseMinutes: "Thời gian phản hồi",
  OnsiteHours: "Thời gian xử lý trực tiếp (giờ)",
  WorkaroundHours: "Thời gian xử lý tạm thời (giờ)",
  ResolutionDays: "Thời gian xử lý triệt để (ngày)",
  EffectiveFrom: "Bắt đầu hiệu lực",
  EffectiveTo: "Kết thúc hiệu lực",
  Status: "Trạng thái",
};

export default class SlaVersionHistoryReader {
  public constructor(private readonly auditService: AuditService) {}

  public async getPolicyHistory(
    policyId: number,
  ): Promise<readonly IAuditVersionViewModel[]> {
    if (!Number.isInteger(policyId) || policyId <= 0) {
      throw new Error("SLA policy ID phải là số nguyên dương.");
    }
    if (!ENV_TSS_SLA_DEFINITIONS_LIST_TITLE) {
      throw new Error("TSS_SLA_DEFINITIONS_LIST_TITLE chưa được cấu hình.");
    }
    const result = await this.auditService.getAuditHistory(
      ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
      policyId,
    );
    return AuditHistoryMapper.computeVersionChanges(
      result.versions,
      SLA_FIELD_LABELS as Record<string, string>,
    );
  }
}
