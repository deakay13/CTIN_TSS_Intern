import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Modal, formControlStyles, DropdownField } from "@core/ui";
import type { ProjectTimeFilterMode } from "../../viewmodels/useProjectListVM";
import styles from "./ExportOptionsModal.module.scss"; // Styles for export options modal

export interface IExportOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (exportType: "list" | "matrix" | "worklogs", selectedEmployeeEmail?: string) => void;
  isExporting: boolean;
  timeFilterMode: ProjectTimeFilterMode;
  currentYear: number;
  currentMonth: number;
  currentQuarter: number;
  currentWeek: number;
  activeFilterCount: number;
  employees: { id: number; name: string; email: string }[];
}

export const ExportOptionsModal: React.FC<IExportOptionsModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isExporting,
  timeFilterMode,
  currentYear,
  currentMonth,
  currentQuarter,
  currentWeek,
  activeFilterCount,
  employees,
}) => {
  const [exportType, setExportType] = React.useState<"list" | "matrix" | "worklogs">("list");
  const [selectedEmployeeEmail, setSelectedEmployeeEmail] = React.useState<string>("");

  // Reset export type and employee to default when the modal is opened
  React.useEffect(() => {
    if (isOpen) {
      setExportType("list");
      setSelectedEmployeeEmail("");
    }
  }, [isOpen]);

  const handleSubmit = React.useCallback(() => {
    onSubmit(exportType, selectedEmployeeEmail || undefined);
  }, [onSubmit, exportType, selectedEmployeeEmail]);

  // Construct options for dropdown
  const employeeOptions = React.useMemo(() => {
    const sorted = [...employees].sort((a, b) => a.name.localeCompare(b.name, "vi"));
    return [
      { value: "", label: "Tất cả nhân sự" },
      ...sorted.map(e => ({
        value: e.email,
        label: e.name
      }))
    ];
  }, [employees]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tùy chọn Xuất Excel"
      headerIcon="ExcelDocument"
      size="medium"
      footer={
        <div className={styles.footerActions}>
          <button
            type="button"
            className={formControlStyles.buttonGhost}
            onClick={onClose}
            disabled={isExporting}
          >
            Hủy
          </button>
          <button
            type="button"
            className={formControlStyles.buttonPrimary}
            onClick={handleSubmit}
            disabled={isExporting}
          >
            {isExporting ? "Đang xuất..." : "Xuất Excel"}
          </button>
        </div>
      }
    >
      <div className={styles.modalContent}>
        <div>
          <span className={styles.title}>Chọn loại báo cáo cần xuất:</span>
          <div className={styles.optionsList}>
            <label className={styles.optionLabel}>
              <input
                type="radio"
                name="exportType"
                value="list"
                checked={exportType === "list"}
                onChange={() => setExportType("list")}
              />
              <div className={styles.optionText}>
                <strong>Danh sách thông tin dự án</strong>
                <span>
                  Xuất các dự án kèm thông tin chung (BU, AM, Ngân sách, Leader, Thành viên...) tương tự giao diện hiện tại.
                </span>
              </div>
            </label>

            <label className={styles.optionLabel}>
              <input
                type="radio"
                name="exportType"
                value="matrix"
                checked={exportType === "matrix"}
                onChange={() => setExportType("matrix")}
              />
              <div className={styles.optionText}>
                <strong>Ma trận phân bổ nỗ lực dự án</strong>
                <span>
                  Báo cáo tổng hợp số ngày công đóng góp của từng nhân sự vào các dự án theo tuần hoặc tháng.
                </span>
              </div>
            </label>

            <label className={styles.optionLabel}>
              <input
                type="radio"
                name="exportType"
                value="worklogs"
                checked={exportType === "worklogs"}
                onChange={() => setExportType("worklogs")}
              />
              <div className={styles.optionText}>
                <strong>Nhật ký công việc chi tiết</strong>
                <span>
                  Xuất toàn bộ các dòng nhật ký chi tiết (nội dung công việc, khó khăn, kế hoạch) đã báo cáo của dự án.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Lựa chọn nhân viên lọc dữ liệu xuất */}
        <div className={styles.employeeFilterSection}>
          <DropdownField
            label="Lọc theo nhân sự (Mặc định xuất tất cả):"
            options={employeeOptions}
            value={selectedEmployeeEmail}
            onChange={setSelectedEmployeeEmail}
            searchable
            searchPlaceholder="Tìm tên hoặc email nhân sự..."
          />
        </div>

        <div className={styles.infoBlock}>
          <Icon iconName="Filter" className={styles.infoIcon} />
          <span>Kỳ báo cáo đang áp dụng: </span>
          <strong>
            {timeFilterMode === "year" && `Năm ${currentYear}`}
            {timeFilterMode === "quarter" && `Quý ${currentQuarter}/${currentYear}`}
            {timeFilterMode === "month" && `Tháng ${currentMonth}/${currentYear}`}
            {timeFilterMode === "week" && `Tuần ${currentWeek}/${currentYear}`}
          </strong>
          {activeFilterCount > 0 && (
            <div className={styles.filterWarning}>
              * Báo cáo sẽ tự động lọc theo các tiêu chí phụ bạn đang chọn ngoài danh sách ({activeFilterCount} bộ lọc).
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ExportOptionsModal;

