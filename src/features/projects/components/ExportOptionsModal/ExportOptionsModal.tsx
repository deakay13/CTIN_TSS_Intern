import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Modal, formControlStyles } from "@core/ui";
import type { ProjectTimeFilterMode } from "../../viewmodels/useProjectListVM";
import { removeVietnameseTones } from "@core/helper";
import styles from "./ExportOptionsModal.module.scss"; // Styles for export options modal

export interface IExportOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    exportType: "list" | "matrix" | "worklogs",
    selectedEmployeeEmails?: string[],
    selectedDepartmentCodes?: string[]
  ) => void;
  isExporting: boolean;
  timeFilterMode: ProjectTimeFilterMode;
  currentYear: number;
  currentMonth: number;
  currentQuarter: number;
  currentWeek: number;
  activeFilterCount: number;
  employees: { id: number; name: string; email: string }[];
  departments?: { id: number; name: string; code: string }[];
  deptMembersMap?: Record<string, string[]>;
  isManager?: boolean;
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
  departments = [],
  deptMembersMap = {},
  isManager = false,
}) => {
  const [exportType, setExportType] = React.useState<"list" | "matrix" | "worklogs">("matrix");
  const [selectedEmployeeEmails, setSelectedEmployeeEmails] = React.useState<string[]>([]);
  const [selectedDepartmentCodes, setSelectedDepartmentCodes] = React.useState<string[]>([]);
  const [employeeSearch, setEmployeeSearch] = React.useState<string>("");

  // Reset fields when the modal is opened
  React.useEffect(() => {
    if (isOpen) {
      setExportType("matrix");
      setSelectedEmployeeEmails([]);
      setSelectedDepartmentCodes([]);
      setEmployeeSearch("");
    }
  }, [isOpen]);

  const toggleDepartment = (code: string) => {
    setSelectedDepartmentCodes(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
    // Reset selected employee emails to avoid inconsistent multi-filters
    setSelectedEmployeeEmails([]);
  };

  const toggleEmployee = (email: string) => {
    const lowerEmail = email.toLowerCase();
    setSelectedEmployeeEmails(prev =>
      prev.map(e => e.toLowerCase()).includes(lowerEmail)
        ? prev.filter(e => e.toLowerCase() !== lowerEmail)
        : [...prev, email]
    );
  };

  const handleSubmit = React.useCallback(() => {
    onSubmit(
      exportType,
      selectedEmployeeEmails.length > 0 ? selectedEmployeeEmails : undefined,
      selectedDepartmentCodes.length > 0 ? selectedDepartmentCodes : undefined
    );
  }, [onSubmit, exportType, selectedEmployeeEmails, selectedDepartmentCodes]);

  // Filter employees based on selected departments (only for Manager)
  const filteredEmployeesByDept = React.useMemo(() => {
    if (!isManager || selectedDepartmentCodes.length === 0) return employees;
    const allowedEmails = new Set<string>();
    selectedDepartmentCodes.forEach((code) => {
      const emails = deptMembersMap[code] || [];
      emails.forEach((email) => allowedEmails.add(email.toLowerCase()));
    });
    return employees.filter((emp) => allowedEmails.has(emp.email.toLowerCase()));
  }, [employees, selectedDepartmentCodes, deptMembersMap, isManager]);

  // Apply search on visible employees list
  const visibleEmployees = React.useMemo(() => {
    if (!employeeSearch.trim()) return filteredEmployeesByDept;
    const q = removeVietnameseTones(employeeSearch.trim().toLowerCase());
    return filteredEmployeesByDept.filter(
      (emp) =>
        removeVietnameseTones(emp.name.toLowerCase()).includes(q) ||
        emp.email.toLowerCase().includes(q)
    );
  }, [filteredEmployeesByDept, employeeSearch]);

  const sortedDepartments = React.useMemo(() => {
    return [...departments].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [departments]);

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
                value="matrix"
                checked={exportType === "matrix"}
                onChange={() => setExportType("matrix")}
              />
              <div className={styles.optionText}>
                <strong>Báo cáo tuần dạng bảng Ma trận (Excel)</strong>
                <span>
                  Báo cáo tổng hợp số ngày công đóng góp của từng nhân sự vào các dự án theo tuần hoặc tháng (phù hợp gửi báo cáo nhanh).
                </span>
              </div>
            </label>

            <label className={styles.optionLabel}>
              <input
                type="radio"
                name="exportType"
                value="list"
                checked={exportType === "list"}
                onChange={() => setExportType("list")}
              />
              <div className={styles.optionText}>
                <strong>Danh mục thông tin dự án</strong>
                <span>
                  Xuất danh mục các dự án đang quản lý kèm thông tin chung (BU, AM, Ngân sách, Leader, Thành viên...).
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
                <strong>Cơ sở dữ liệu (Database) nhật ký chi tiết</strong>
                <span>
                  Xuất bảng dữ liệu nhật ký thô chi tiết (tên nhân sự, email, dự án, ngày công, nội dung, rủi ro, kế hoạch) của toàn bộ trung tâm hoặc nhân sự được chọn.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Lọc theo phòng ban (Chỉ dành cho Manager) */}
        {isManager && sortedDepartments.length > 0 && (
          <div className={styles.employeeFilterSection}>
            <span className={styles.title}>
              Lọc theo phòng ban {selectedDepartmentCodes.length > 0 ? `(Đang chọn: ${selectedDepartmentCodes.length})` : "(Mặc định chọn tất cả)"}:
            </span>
            <div className={styles.multiselectContainer}>
              {sortedDepartments.map((d) => (
                <label key={d.code} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={selectedDepartmentCodes.includes(d.code)}
                    onChange={() => toggleDepartment(d.code)}
                  />
                  <span>{d.name} ({d.code})</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Lọc theo nhân sự */}
        <div className={styles.employeeFilterSection}>
          <span className={styles.title}>
            Lọc theo nhân sự {selectedEmployeeEmails.length > 0 ? `(Đang chọn: ${selectedEmployeeEmails.length})` : "(Mặc định chọn tất cả)"}:
          </span>
          <input
            type="text"
            className={styles.searchField}
            placeholder="Tìm tên hoặc email nhân sự..."
            value={employeeSearch}
            onChange={(e) => setEmployeeSearch(e.target.value)}
          />
          <div className={styles.multiselectContainer}>
            {visibleEmployees.length === 0 ? (
              <span style={{ fontSize: 12, color: "#94a3b8", padding: 4 }}>Không tìm thấy nhân sự phù hợp</span>
            ) : (
              visibleEmployees.map((e) => (
                <label key={e.email} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={selectedEmployeeEmails.map(email => email.toLowerCase()).includes(e.email.toLowerCase())}
                    onChange={() => toggleEmployee(e.email)}
                  />
                  <span>{e.name} ({e.email})</span>
                </label>
              ))
            )}
          </div>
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

