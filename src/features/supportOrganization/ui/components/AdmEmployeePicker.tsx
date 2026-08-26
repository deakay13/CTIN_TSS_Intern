import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";

export interface IAdmEmployeePickerItem {
  readonly id: number;
  readonly title: string;
  readonly employeeCode?: string;
  readonly isActive?: boolean;
}

export interface IAdmEmployeePickerProps {
  readonly label?: string;
  readonly required?: boolean;
  readonly value?: number;
  readonly employees: readonly IAdmEmployeePickerItem[];
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly errorMessage?: string;
  onChange(employeeId?: number): void;
}

const PAGE_SIZE = 25;

const removeVietnameseTones = (str: string): string => {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
};

const displayEmployee = (title: string, employeeCode?: string): string => {
  if (!employeeCode) return title || "";
  return `${title} — ${employeeCode}`;
};

const LoadMoreSentinel: React.FC<{ onVisible: () => void }> = ({ onVisible }) => {
  const sentinelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!sentinelRef.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onVisible();
    });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [onVisible]);

  return <div ref={sentinelRef} style={{ height: "1px" }} aria-hidden="true" />;
};

export const AdmEmployeePicker: React.FC<IAdmEmployeePickerProps> = ({
  label = "Nhân sự",
  required = false,
  value,
  employees,
  disabled = false,
  placeholder = "Chọn nhân sự",
  errorMessage,
  onChange,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [renderedCount, setRenderedCount] = React.useState(PAGE_SIZE);
  const controlRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const selectedEmployee = React.useMemo(
    () => (value ? employees.find((e) => e.id === value) : undefined),
    [employees, value]
  );

  const selectedLabel = selectedEmployee
    ? displayEmployee(selectedEmployee.title, selectedEmployee.employeeCode)
    : placeholder;

  const normalizedSearch = removeVietnameseTones(searchTerm.trim().toLowerCase());

  const filteredEmployees = React.useMemo(() => {
    if (!normalizedSearch) return employees;
    return employees.filter((e) => {
      const fullText = removeVietnameseTones(displayEmployee(e.title, e.employeeCode).toLowerCase());
      return fullText.includes(normalizedSearch);
    });
  }, [employees, normalizedSearch]);

  const visibleEmployees = React.useMemo(() => {
    return filteredEmployees.slice(0, renderedCount);
  }, [filteredEmployees, renderedCount]);

  const hasMore = visibleEmployees.length < filteredEmployees.length;

  const loadMore = React.useCallback(() => {
    setRenderedCount((prev) => Math.min(prev + PAGE_SIZE, filteredEmployees.length));
  }, [filteredEmployees.length]);

  const handleOpen = () => {
    if (disabled || employees.length === 0) return;
    setSearchTerm("");
    setRenderedCount(PAGE_SIZE);
    setIsOpen((prev) => !prev);
  };

  const handleDismiss = () => {
    setIsOpen(false);
    setSearchTerm("");
  };

  const handleSelect = (employeeId: number) => {
    onChange(employeeId);
    handleDismiss();
  };

  return (
    <div style={{ width: "100%", minWidth: 0 }}>
      {label && (
        <label
          style={{
            display: "block",
            fontSize: "13px",
            fontWeight: 600,
            color: "#334155",
            marginBottom: "4px",
          }}
        >
          {label}
          {required && <span style={{ color: "#dc2626", marginLeft: "4px" }}>*</span>}
        </label>
      )}

      <div ref={controlRef} style={{ position: "relative", width: "100%" }}>
        <button
          type="button"
          disabled={disabled || employees.length === 0}
          onClick={handleOpen}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          style={{
            width: "100%",
            height: "36px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 12px",
            borderRadius: "6px",
            border: `1px solid ${errorMessage ? "#dc2626" : isOpen ? "#0078d4" : "#cbd5e1"}`,
            backgroundColor: disabled || employees.length === 0 ? "#f8fafc" : "#ffffff",
            color: selectedEmployee ? "#1e293b" : "#64748b",
            fontSize: "13px",
            textAlign: "left",
            cursor: disabled || employees.length === 0 ? "not-allowed" : "pointer",
            boxShadow: isOpen ? "0 0 0 2px rgba(0, 120, 212, 0.15)" : "0 1px 2px rgba(0, 0, 0, 0.03)",
            transition: "all 0.15s ease-in-out",
            outline: "none",
          }}
        >
          <span
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {employees.length === 0 ? "Chưa có nhân sự nào" : selectedLabel}
          </span>

          <Icon
            iconName="ChevronDown"
            style={{
              fontSize: "12px",
              color: "#0078d4",
              transform: isOpen ? "rotate(180deg)" : "none",
              transition: "transform 0.15s ease",
              marginLeft: "8px",
              flexShrink: 0,
            }}
          />
        </button>

        {isOpen && (
          <Callout
            target={controlRef.current}
            onDismiss={handleDismiss}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed
            calloutWidth={controlRef.current ? controlRef.current.clientWidth : undefined}
            styles={{
              calloutMain: {
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                boxShadow: "0 10px 25px rgba(15, 23, 42, 0.18)",
                overflow: "hidden",
                maxHeight: 320,
              },
            }}
            setInitialFocus={false}
          >
            {/* Search Input Box */}
            <div
              style={{
                position: "relative",
                padding: "8px 10px",
                borderBottom: "1px solid #e2e8f0",
                backgroundColor: "#f8fafc",
              }}
            >
              <Icon
                iconName="Search"
                style={{
                  position: "absolute",
                  left: "18px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#64748b",
                  fontSize: "13px",
                  pointerEvents: "none",
                }}
              />
              <input
                ref={searchInputRef}
                autoFocus
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setRenderedCount(PAGE_SIZE);
                }}
                placeholder="Tìm theo họ tên hoặc mã nhân sự..."
                style={{
                  width: "100%",
                  height: "32px",
                  padding: "0 30px 0 28px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  color: "#1e293b",
                  outline: "none",
                  backgroundColor: "#ffffff",
                  boxSizing: "border-box",
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    handleDismiss();
                  }
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setRenderedCount(PAGE_SIZE);
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  style={{
                    position: "absolute",
                    right: "16px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: "none",
                    background: "transparent",
                    color: "#94a3b8",
                    cursor: "pointer",
                    fontSize: "14px",
                    padding: 0,
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Employee Option List */}
            <div
              role="listbox"
              style={{
                maxHeight: 240,
                overflowY: "auto",
                padding: "4px 0",
              }}
            >
              {/* No results */}
              {visibleEmployees.length === 0 && (
                <div
                  style={{
                    padding: "16px",
                    textAlign: "center",
                    color: "#64748b",
                    fontSize: "13px",
                  }}
                >
                  Không tìm thấy nhân sự phù hợp
                </div>
              )}

              {/* Rendered Employees (Lazy Loaded in Chunks) */}
              {visibleEmployees.map((employee) => {
                const isSelected = value === employee.id;
                const employeeText = displayEmployee(employee.title, employee.employeeCode);

                return (
                  <div
                    key={employee.id}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(employee.id)}
                    style={{
                      padding: "8px 12px",
                      fontSize: "13px",
                      cursor: "pointer",
                      backgroundColor: isSelected ? "#eff6ff" : "transparent",
                      color: isSelected ? "#1d4ed8" : "#1e293b",
                      fontWeight: isSelected ? 600 : 400,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      transition: "background-color 0.1s ease",
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.backgroundColor = "#f8fafc";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.backgroundColor = "transparent";
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>
                      {employeeText}
                    </span>
                    {isSelected && (
                      <Icon iconName="CheckMark" style={{ color: "#0078d4", fontSize: "12px", flexShrink: 0 }} />
                    )}
                  </div>
                );
              })}

              {/* Lazy Loading Sentinel */}
              {hasMore && <LoadMoreSentinel onVisible={loadMore} />}

              {/* Loading more indicator */}
              {hasMore && (
                <div
                  style={{
                    padding: "6px 12px",
                    textAlign: "center",
                    color: "#94a3b8",
                    fontSize: "11px",
                  }}
                >
                  Đang hiển thị {visibleEmployees.length} / {filteredEmployees.length} nhân sự (cuộn để tải thêm)...
                </div>
              )}
            </div>
          </Callout>
        )}
      </div>

      {errorMessage && (
        <span style={{ fontSize: "12px", color: "#dc2626", marginTop: "4px", display: "block" }}>
          {errorMessage}
        </span>
      )}
    </div>
  );
};
