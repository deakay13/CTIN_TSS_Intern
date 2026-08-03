import * as React from "react";
import { Stack, PrimaryButton } from "@fluentui/react";
import { ITssEmployee } from "../../domain/models";

export interface ITssEmployeeCardListProps {
  employees: ITssEmployee[];
  onSelectEmployee?: (emp: ITssEmployee) => void;
}

export const TssEmployeeCardList: React.FC<ITssEmployeeCardListProps> = ({
  employees,
  onSelectEmployee,
}) => {
  if (!employees || employees.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "24px", color: "#64748b", fontSize: "13px" }}>
        Không có dữ liệu nhân sự TSS.
      </div>
    );
  }

  return (
    <Stack tokens={{ childrenGap: 12 }}>
      {employees.map((emp) => {
        const isActive = emp.status === "Active";
        return (
          <div
            key={emp.id || emp.employeeId}
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "8px",
              padding: "14px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600, fontSize: "14px", color: "#0f172a" }}>
                {emp.displayName || emp.employeeId}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  padding: "2px 8px",
                  borderRadius: "12px",
                  fontWeight: 600,
                  background: isActive ? "#dcfce7" : "#f1f5f9",
                  color: isActive ? "#166534" : "#64748b",
                }}
              >
                {isActive ? "Hoạt động" : "Tạm ngưng"}
              </span>
            </div>

            <div style={{ fontSize: "12px", color: "#64748b", marginTop: "6px" }}>
              Mã NV: <strong>{emp.employeeId}</strong>
              {emp.jobTitle ? ` • ${emp.jobTitle}` : ""}
            </div>

            {emp.email && (
              <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                Email: {emp.email}
              </div>
            )}

            {emp.departmentName && (
              <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                Phòng ban: {emp.departmentName}
              </div>
            )}

            {onSelectEmployee && (
              <div style={{ marginTop: "12px", display: "flex", gap: "8px" }}>
                <PrimaryButton
                  text="Chi tiết"
                  onClick={() => onSelectEmployee(emp)}
                  styles={{ root: { minHeight: "44px", borderRadius: "6px", fontSize: "12px" } }}
                />
              </div>
            )}
          </div>
        );
      })}
    </Stack>
  );
};
