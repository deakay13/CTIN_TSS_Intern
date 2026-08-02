import * as React from "react";
import {
  DetailsList,
  DetailsListLayoutMode,
  IColumn,
  SelectionMode,
  Text,
  Stack,
  Icon,
  DefaultButton,
  PrimaryButton,
  Spinner,
  SpinnerSize,
} from "@fluentui/react";
import { PermissionAssignment, PrincipalType } from "../../domain/models";
import { SYSTEM_ADMIN_SET_CODE } from "../../constants";
import { useIsMobile } from "@core/hooks";
import { Modal, ModalDangerButton, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui/Modal";

export interface IPermissionAssignmentListTableProps {
  assignments: PermissionAssignment[];
  isLoading: boolean;
  onDeactivate: (id: number | string) => Promise<{ success: boolean; message?: string }> | Promise<boolean>;
  onViewScope: (assignment: PermissionAssignment) => void;
  onOpenCreateDialog?: () => void;
}

const getScopePreviewButtonStyles = (height: number) => ({
  root: {
    height,
    padding: "0 10px",
    fontSize: "12px",
    borderRadius: "4px",
    color: "#005a9e",
    backgroundColor: "#ffffff",
    borderColor: "#0078d4",
    boxShadow: "0 1px 2px rgba(0, 120, 212, 0.18)",
    selectors: {
      ":hover": {
        color: "#ffffff",
        backgroundColor: "#0078d4",
        borderColor: "#0078d4",
        boxShadow: "0 2px 5px rgba(0, 120, 212, 0.3)",
      },
      ":focus-visible": {
        outline: "2px solid #005a9e",
        outlineOffset: "2px",
      },
    },
  },
});

export const PermissionAssignmentListTable: React.FC<IPermissionAssignmentListTableProps> = ({
  assignments,
  isLoading,
  onDeactivate,
  onViewScope,
  onOpenCreateDialog,
}) => {
  const isMobile = useIsMobile();
  const [deactivatingId, setDeactivatingId] = React.useState<number | string | null>(null);
  const [deactivateAlertMessage, setDeactivateAlertMessage] = React.useState<string | null>(null);

  const getPrincipalBadge = (type: PrincipalType) => {
    switch (type) {
      case "User":
        return {
          bg: "#eff6ff",
          color: "#1d4ed8",
          border: "#bfdbfe",
          icon: "Contact",
          label: "Cá nhân",
        };
      case "M365Group":
        return {
          bg: "#f3e8ff",
          color: "#6b21a8",
          border: "#e9d5ff",
          icon: "Group",
          label: "Nhóm M365",
        };
      case "SupportTeam":
        return {
          bg: "#ecfdf5",
          color: "#047857",
          border: "#a7f3d0",
          icon: "People",
          label: "Đội HTKT",
        };
      default:
        return {
          bg: "#f1f5f9",
          color: "#475569",
          border: "#cbd5e1",
          icon: "Permissions",
          label: type,
        };
    }
  };

  const columns: IColumn[] = [
    {
      key: "principalKey",
      name: "Định danh đối tượng",
      fieldName: "principalKey",

      minWidth: 160,
      maxWidth: 240,
      isResizable: true,
      onRender: (item: PermissionAssignment) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
          <Icon iconName="ContactList" style={{ color: "#0078d4" }} />
          <Text style={{ fontWeight: 600, fontFamily: "monospace", fontSize: "13px" }}>
            {item.principalKey}
          </Text>
        </Stack>
      ),
    },
    {
      key: "principalType",
      name: "Loại đối tượng",
      fieldName: "principalType",
      minWidth: 120,
      maxWidth: 150,
      isResizable: true,
      onRender: (item: PermissionAssignment) => {
        const badge = getPrincipalBadge(item.principalType);
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "2px 8px",
              borderRadius: "12px",
              backgroundColor: badge.bg,
              color: badge.color,
              border: `1px solid ${badge.border}`,
              fontSize: "12px",
              fontWeight: 500,
            }}
          >
            <Icon iconName={badge.icon} style={{ fontSize: "11px" }} />
            {badge.label}
          </span>
        );
      },
    },
    {
      key: "permissionSetCode",
      name: "Tập quyền RBAC",
      fieldName: "permissionSetCode",
      minWidth: 140,
      maxWidth: 180,
      isResizable: true,
      onRender: (item: PermissionAssignment) => {
        const isSysAdmin = item.permissionSetCode === SYSTEM_ADMIN_SET_CODE;
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "2px 10px",
              borderRadius: "6px",
              backgroundColor: isSysAdmin ? "#fef2f2" : "#f0f9ff",
              color: isSysAdmin ? "#991b1b" : "#0369a1",
              border: `1px solid ${isSysAdmin ? "#fecaca" : "#bae6fd"}`,
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            <Icon iconName={isSysAdmin ? "LockSolid" : "Shield"} style={{ fontSize: "11px" }} />
            {item.permissionSetCode || "N/A"}
          </span>
        );
      },
    },
    {
      key: "dataScopeJson",
      name: "Phạm vi Dữ liệu",
      fieldName: "dataScopeJson",
      minWidth: 120,
      maxWidth: 160,
      isResizable: true,
      onRender: (item: PermissionAssignment) => (
        <DefaultButton
          text="Xem phễu"
          iconProps={{ iconName: "Filter" }}
          ariaLabel={`Xem phễu lọc cho ${item.principalKey}`}
          onClick={() => onViewScope(item)}
          styles={getScopePreviewButtonStyles(30)}
        />
      ),
    },
    {
      key: "isActive",
      name: "Trạng thái",
      fieldName: "isActive",
      minWidth: 100,
      maxWidth: 120,
      isResizable: true,
      onRender: (item: PermissionAssignment) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }}>
          <span
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              backgroundColor: item.isActive ? "#22c55e" : "#94a3b8",
            }}
          />
          <Text style={{ fontSize: "12px", color: item.isActive ? "#166534" : "#475569" }}>
            {item.isActive ? "Hoạt động" : "Đã ngưng"}
          </Text>
        </Stack>
      ),
    },
    {
      key: "actions",
      name: "Thao tác",
      minWidth: 100,
      maxWidth: 120,
      onRender: (item: PermissionAssignment) => (
        <DefaultButton
          text="Hủy gán"
          iconProps={{ iconName: "Delete" }}
          disabled={!item.isActive || isLoading}
          onClick={() => setDeactivatingId(item.id)}
          styles={{
            root: {
              height: "26px",
              padding: "0 8px",
              fontSize: "12px",
              color: "#dc2626",
              borderColor: "#fca5a5",
              borderRadius: "4px",
              selectors: {
                ":hover": {
                  backgroundColor: "#fef2f2",
                  color: "#991b1b",
                },
              },
            },
          }}
        />
      ),
    },
  ];

  const handleConfirmDeactivate = async () => {
    if (deactivatingId !== null) {
      const targetId = deactivatingId;
      setDeactivatingId(null);
      const res = await onDeactivate(targetId);
      if (typeof res === "object" && res !== null && res.success === false) {
        setDeactivateAlertMessage(res.message || "Không thể hủy gán phân quyền.");
      } else if (res === false) {
        setDeactivateAlertMessage("Không thể hủy gán phân quyền.");
      }
    }
  };

  if (isLoading && assignments.length === 0) {
    return (
      <Stack verticalAlign="center" horizontalAlign="center" style={{ padding: "40px 0" }}>
        <Spinner size={SpinnerSize.large} label="Đang tải danh sách gán phân quyền..." />
      </Stack>
    );
  }

  if (assignments.length === 0) {
    return (
      <Stack
        verticalAlign="center"
        horizontalAlign="center"
        tokens={{ childrenGap: 12 }}
        style={{
          padding: "40px 20px",
          background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
          borderRadius: "10px",
          border: "1px dashed #cbd5e1",
          margin: "8px 0",
        }}
      >
        <Icon iconName="Permissions" style={{ fontSize: 36, color: "#94a3b8" }} />
        <Text style={{ fontWeight: 600, fontSize: "15px", color: "#1e293b" }}>
          Chưa có bản ghi phân quyền nào
        </Text>
        <Text style={{ fontSize: "13px", color: "#64748b", maxWidth: "450px", textAlign: "center" }}>
          Hãy phân bổ tập quyền cho User, M365 Group hoặc Support Team để kích hoạt ma trận phân quyền hệ thống.
        </Text>

        {onOpenCreateDialog && (
          <PrimaryButton
            iconProps={{ iconName: "Add" }}
            text="Gán quyền Mới"
            onClick={onOpenCreateDialog}

            styles={{
              root: {
                borderRadius: "6px",
                height: "36px",
                fontSize: "13px",
                backgroundColor: "#0078d4",
                marginTop: "4px",
              },
            }}
          />
        )}
      </Stack>
    );
  }


  // Mobile view: Card stack layout
  if (isMobile) {
    return (
      <Stack tokens={{ childrenGap: 10 }} style={{ marginTop: 12 }}>
        {assignments.map((item) => {
          const badge = getPrincipalBadge(item.principalType);
          const isSysAdmin = item.permissionSetCode === SYSTEM_ADMIN_SET_CODE;
          return (
            <div
              key={String(item.id)}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                padding: "12px",
                boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
              }}
            >
              <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                <Text style={{ fontWeight: 600, fontFamily: "monospace", fontSize: "13px" }}>
                  {item.principalKey}
                </Text>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "2px 8px",
                    borderRadius: "12px",
                    backgroundColor: badge.bg,
                    color: badge.color,
                    fontSize: "11px",
                  }}
                >
                  <Icon iconName={badge.icon} /> {badge.label}
                </span>
              </Stack>

              <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ marginTop: 10 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "2px 8px",
                    borderRadius: "6px",
                    backgroundColor: isSysAdmin ? "#fef2f2" : "#f0f9ff",
                    color: isSysAdmin ? "#991b1b" : "#0369a1",
                    fontSize: "12px",
                    fontWeight: 600,
                  }}
                >
                  {item.permissionSetCode}
                </span>
              </Stack>

              <Stack horizontal tokens={{ childrenGap: 8 }} style={{ marginTop: 12 }}>
                <DefaultButton
                  text="Xem phễu"
                  iconProps={{ iconName: "Filter" }}
                  ariaLabel={`Xem phễu lọc cho ${item.principalKey}`}
                  onClick={() => onViewScope(item)}
                  styles={{ root: { ...getScopePreviewButtonStyles(44).root, flex: 1 } }}
                />
                <DefaultButton
                  text="Hủy gán"
                  iconProps={{ iconName: "Delete" }}
                  disabled={!item.isActive || isLoading}
                  onClick={() => setDeactivatingId(item.id)}
                  styles={{ root: { height: 44, flex: 1 } }}
                />
              </Stack>
            </div>
          );
        })}
      </Stack>
    );
  }

  return (
    <>
      {onOpenCreateDialog && (
        <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ marginBottom: "6px" }}>
          <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b" }}>
            Danh sách Bản ghi Gán phân quyền ({assignments.length})
          </Text>
          <PrimaryButton
            iconProps={{ iconName: "Add" }}
            text="Gán quyền Mới"
            onClick={onOpenCreateDialog}
            styles={{
              root: {
                height: "34px",
                borderRadius: "6px",
                fontSize: "12px",
                fontWeight: 600,
                backgroundColor: "#0078d4",
                boxShadow: "0 2px 4px rgba(0, 120, 212, 0.2)",
              },
            }}
          />
        </Stack>
      )}

      <DetailsList
        items={assignments}
        columns={columns}
        setKey="id"
        layoutMode={DetailsListLayoutMode.justified}
        selectionMode={SelectionMode.none}
        isHeaderVisible
        styles={{
          root: { marginTop: 0, paddingTop: 0 },
          headerWrapper: { marginTop: 0, paddingTop: 0 },
        }}
      />

      <Modal
        isOpen={deactivatingId !== null}
        onClose={() => setDeactivatingId(null)}
        title="Xác nhận Hủy gán phân quyền"
        headerIcon="Warning"
        size="small"
        footer={
          <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
            <ModalSecondaryButton onClick={() => setDeactivatingId(null)}>
              Quay lại
            </ModalSecondaryButton>
            <ModalDangerButton onClick={handleConfirmDeactivate}>
              Đồng ý Hủy gán
            </ModalDangerButton>
          </Stack>
        }
      >
        <Text style={{ fontSize: "13px", color: "#334155" }}>
          Bạn có chắc chắn muốn hủy kích hoạt bản ghi phân quyền này không? Hành động này có thể làm thay đổi ma trận hiệu lực của đối tượng.
        </Text>
      </Modal>

      <Modal
        isOpen={deactivateAlertMessage !== null}
        onClose={() => setDeactivateAlertMessage(null)}
        title="Không thể Hủy gán phân quyền"
        headerIcon="ErrorBadge"
        size="small"
        footer={
          <Stack horizontal horizontalAlign="end">
            <ModalPrimaryButton onClick={() => setDeactivateAlertMessage(null)}>
              Đã hiểu
            </ModalPrimaryButton>
          </Stack>
        }
      >
        <Text style={{ fontSize: "13px", color: "#334155" }}>
          {deactivateAlertMessage}
        </Text>
      </Modal>
    </>
  );
};
