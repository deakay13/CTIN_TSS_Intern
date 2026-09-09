import type { ProjectImportComparisonStatus } from "../models/IProjectImportComparison";

export const PROJECT_IMPORT_COMPARISON_LABELS: Record<ProjectImportComparisonStatus, string> = {
  new: "Dữ liệu mới", link: "Bổ sung liên kết dự án", unchanged: "Không đổi", fill: "Bổ sung ô trống",
  conflict: "Khác dữ liệu", invalid: "Cần kiểm tra",
};
export const PROJECT_IMPORT_BATCH_LABELS = {
  Completed: "Hoàn tất", PartiallyFailed: "Có dòng lỗi", Failed: "Không thành công",
} as const;
