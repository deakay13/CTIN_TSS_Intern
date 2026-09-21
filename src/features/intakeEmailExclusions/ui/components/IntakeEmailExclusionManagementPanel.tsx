import * as React from "react";
import {
  Icon,
  MessageBar,
  MessageBarType,
  Stack,
} from "@fluentui/react";

import {
  ActionButton,
  ConfirmDialog,
  DataTable,
  DropdownField,
  EditButton,
  PageState,
  SearchBox,
} from "@core/ui";
import type { Column } from "@core/ui";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { AdmTabHeader } from "@features/supportOrganization/ui/components/AdmTabHeader";

import type { IIntakeEmailExclusionRule } from "../../domain/models/IntakeEmailExclusion";
import { IntakeEmailExclusionService } from "../../services/IntakeEmailExclusionService";
import { IntakeEmailExclusionViewModel } from "../viewModels/IntakeEmailExclusionViewModel";
import { IntakeEmailExclusionFormDialog } from "./IntakeEmailExclusionFormDialog";

export interface IIntakeEmailExclusionManagementPanelProps {
  readonly service: IntakeEmailExclusionService;
}

interface IStatusConfirmation {
  readonly rule: IIntakeEmailExclusionRule;
  readonly nextIsActive: boolean;
}

const StatusLabel: React.FC<{ readonly isActive: boolean }> = ({ isActive }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
    <Icon iconName={isActive ? "CompletedSolid" : "Blocked2"} aria-hidden="true" />
    {isActive ? "Đang hoạt động" : "Đã ngừng"}
  </span>
);

export const IntakeEmailExclusionManagementPanel: React.FC<
  IIntakeEmailExclusionManagementPanelProps
> = ({ service }) => {
  const viewModel = React.useMemo(
    () => new IntakeEmailExclusionViewModel(service),
    [service],
  );
  const isMobile = useIsMobile(768);
  const [revision, setRevision] = React.useState(0);
  const [formItem, setFormItem] = React.useState<
    IIntakeEmailExclusionRule | null | undefined
  >(undefined);
  const [statusConfirmation, setStatusConfirmation] =
    React.useState<IStatusConfirmation>();
  const [successMessage, setSuccessMessage] = React.useState<string>();
  const forceRender = React.useCallback(() => setRevision((value) => value + 1), []);

  React.useEffect(() => {
    let current = true;
    void viewModel.load().then(() => {
      if (current) forceRender();
    });
    return () => {
      current = false;
    };
  }, [forceRender, viewModel]);

  const openCreate = React.useCallback(() => {
    viewModel.errorMessage = undefined;
    setFormItem(null);
    forceRender();
  }, [forceRender, viewModel]);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(
    () => [
      {
        id: "adm:intake-email-exclusions:create",
        label: "Thêm quy tắc",
        ariaLabel: "Thêm quy tắc email không tiếp nhận",
        iconName: "Add",
        intent: "primary",
        visible: !viewModel.isLoading,
        onInvoke: openCreate,
      },
    ],
    [openCreate, revision, viewModel],
  );
  useRegisterMobileActions("adm:intake-email-exclusions", mobileActions);

  const save = async (
    draft: Parameters<IntakeEmailExclusionViewModel["save"]>[0],
  ): Promise<boolean> => {
    const saved = await viewModel.save(draft, formItem?.id);
    forceRender();
    if (saved) {
      setFormItem(undefined);
      setSuccessMessage(formItem ? "Đã cập nhật quy tắc." : "Đã thêm quy tắc.");
    }
    return saved;
  };

  const changeStatus = async (): Promise<void> => {
    if (!statusConfirmation) return;
    const saved = await viewModel.setActive(
      statusConfirmation.rule.id,
      statusConfirmation.nextIsActive,
    );
    forceRender();
    if (saved) {
      setStatusConfirmation(undefined);
      setSuccessMessage(
        statusConfirmation.nextIsActive
          ? "Đã kích hoạt quy tắc."
          : "Đã ngừng quy tắc.",
      );
    }
  };

  const actions = (rule: IIntakeEmailExclusionRule): React.ReactNode => (
    <Stack horizontal tokens={{ childrenGap: 6 }}>
      <EditButton
        variant="ghost"
        size="small"
        label="Sửa"
        title="Chỉnh sửa"
        aria-label={`Chỉnh sửa ${rule.value}`}
        onClick={() => setFormItem(rule)}
      />
      <ActionButton
        variant="ghost"
        size="small"
        iconName={rule.isActive ? "Blocked2" : "CheckMark"}
        label={rule.isActive ? "Ngừng" : "Kích hoạt"}
        title={rule.isActive ? "Ngừng" : "Kích hoạt"}
        aria-label={`${rule.isActive ? "Ngừng" : "Kích hoạt"} ${rule.value}`}
        disabled={viewModel.changingStatusId === rule.id}
        onClick={() =>
          setStatusConfirmation({ rule, nextIsActive: !rule.isActive })
        }
      />
    </Stack>
  );

  const columns: Column<IIntakeEmailExclusionRule>[] = [
    { id: "value", title: "Email / Tên miền", render: (rule) => rule.value, sortAccessor: (rule) => rule.value, width: "28%" },
    { id: "type", title: "Loại", render: (rule) => rule.matchType === "Email" ? "Email" : "Tên miền", width: "12%" },
    { id: "note", title: "Ghi chú", render: (rule) => rule.note || "—", wrapText: true, width: "28%" },
    { id: "status", title: "Trạng thái", render: (rule) => <StatusLabel isActive={rule.isActive} />, width: "18%" },
    { id: "actions", title: "Thao tác", render: actions, width: "14%", pinnable: false },
  ];

  const records = viewModel.filteredRules;
  return (
    <Stack tokens={{ childrenGap: 16 }}>
      <AdmTabHeader
        title="Email không tiếp nhận"
        subtitle="Quản lý email và tên miền không tiếp nhận trong luồng Intake."
        badgeText={`${viewModel.rules.length} quy tắc`}
        iconName="Blocked2"
        actionText={isMobile ? undefined : "Thêm quy tắc"}
        actionIconName="Add"
        onActionClick={openCreate}
      />

      {successMessage && (
        <MessageBar
          messageBarType={MessageBarType.success}
          onDismiss={() => setSuccessMessage(undefined)}
        >
          {successMessage}
        </MessageBar>
      )}

      <Stack
        horizontal={!isMobile}
        tokens={{ childrenGap: 12 }}
        styles={{ root: { alignItems: isMobile ? "stretch" : "end" } }}
      >
        <SearchBox
          placeholder="Tìm email, tên miền hoặc ghi chú"
          value={viewModel.searchQuery}
          onChange={(value) => {
            viewModel.setSearchQuery(value);
            forceRender();
          }}
          className="intake-email-exclusion-search"
        />
        <div style={{ width: isMobile ? "100%" : 180 }}>
        <DropdownField
          label="Loại"
          value={viewModel.typeFilter}
          options={[
            { value: "ALL", label: "Tất cả" },
            { value: "Email", label: "Email" },
            { value: "Domain", label: "Tên miền" },
          ]}
          onChange={(value) => {
            viewModel.setTypeFilter(value as any);
            forceRender();
          }}
        />
        </div>
        <div style={{ width: isMobile ? "100%" : 190 }}>
        <DropdownField
          label="Trạng thái"
          value={viewModel.statusFilter}
          options={[
            { value: "ALL", label: "Tất cả" },
            { value: "Active", label: "Đang hoạt động" },
            { value: "Inactive", label: "Đã ngừng" },
          ]}
          onChange={(value) => {
            viewModel.setStatusFilter(value as any);
            forceRender();
          }}
        />
        </div>
      </Stack>

      {viewModel.errorMessage && formItem === undefined && (
        <PageState
          kind="error"
          message={viewModel.errorMessage}
          action={{
            label: "Thử lại",
            onClick: () => void viewModel.load().then(forceRender),
          }}
        />
      )}
      {!viewModel.errorMessage && viewModel.isLoading && (
        <PageState kind="loading" message="Đang tải danh sách quy tắc..." />
      )}
      {!viewModel.errorMessage && !viewModel.isLoading && records.length === 0 && (
        <PageState
          kind="empty"
          message={
            viewModel.rules.length === 0
              ? "Chưa có quy tắc email không tiếp nhận."
              : "Không có quy tắc phù hợp bộ lọc."
          }
        />
      )}
      {!viewModel.errorMessage && !viewModel.isLoading && records.length > 0 && (
        isMobile ? (
          <Stack tokens={{ childrenGap: 10 }}>
            {records.map((rule) => (
              <div key={rule.id} style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: 12, background: "#fff" }}>
                <Stack tokens={{ childrenGap: 8 }}>
                  <strong style={{ wordBreak: "break-word" }}>{rule.value}</strong>
                  <span>{rule.matchType === "Email" ? "Email" : "Tên miền"}</span>
                  {rule.note && <span>{rule.note}</span>}
                  <StatusLabel isActive={rule.isActive} />
                  {actions(rule)}
                </Stack>
              </div>
            ))}
          </Stack>
        ) : (
          <DataTable
            items={[...records]}
            columns={columns}
            scrollMode="page"
            showPagination
            pageSize={10}
          />
        )
      )}

      <IntakeEmailExclusionFormDialog
        isOpen={formItem !== undefined}
        item={formItem || undefined}
        rules={viewModel.rules}
        isSaving={viewModel.isSaving}
        errorMessage={formItem !== undefined ? viewModel.errorMessage : undefined}
        onDismiss={() => {
          viewModel.errorMessage = undefined;
          setFormItem(undefined);
          forceRender();
        }}
        onSave={save}
      />
      <ConfirmDialog
        open={!!statusConfirmation}
        title={statusConfirmation?.nextIsActive ? "Xác nhận kích hoạt" : "Xác nhận ngừng hoạt động"}
        subText={statusConfirmation
          ? `${statusConfirmation.rule.value} ${statusConfirmation.nextIsActive ? "sẽ tham gia" : "sẽ không còn tham gia"} đối chiếu Intake.`
          : ""}
        confirmLabel={statusConfirmation?.nextIsActive ? "Kích hoạt" : "Ngừng hoạt động"}
        cancelLabel="Hủy bỏ"
        confirmDisabled={viewModel.changingStatusId !== undefined}
        cancelDisabled={viewModel.changingStatusId !== undefined}
        isConfirmLoading={viewModel.changingStatusId !== undefined}
        onConfirm={() => void changeStatus()}
        onCancel={() => setStatusConfirmation(undefined)}
      />
    </Stack>
  );
};
