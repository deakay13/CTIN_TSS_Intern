import * as React from "react";
import {
  Dropdown,
  Icon,
  SearchBox,
  Stack,
  type IDropdownOption,
} from "@fluentui/react";

import {
  ActionButton,
  ConfirmDialog,
  DataTable,
  PageState,
} from "@core/ui";
import styles from "./IntakeEmailExclusionManagementPanel.module.scss";
import { useToast } from "@core/ui/Toast";
import type { Column } from "@core/ui";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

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

const TYPE_OPTIONS: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả loại" },
  { key: "Email", text: "Email" },
  { key: "Domain", text: "Tên miền" },
];

const STATUS_OPTIONS: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả trạng thái" },
  { key: "Active", text: "Đang hoạt động" },
  { key: "Inactive", text: "Đã ngừng" },
];

const StatusBadge: React.FC<{ readonly isActive: boolean }> = ({ isActive }) => (
  <span
    aria-label={`Trạng thái: ${isActive ? "Đang hoạt động" : "Đã ngừng"}`}
    className={`${styles.statusBadge} ${isActive ? styles.statusBadgeActive : styles.statusBadgeInactive}`}
  >
    <Icon
      aria-hidden="true"
      iconName={isActive ? "CompletedSolid" : "Blocked2"}
      className={styles.statusIcon}
    />
    {isActive ? "Đang hoạt động" : "Đã ngừng"}
  </span>
);

export const IntakeEmailExclusionManagementPanel: React.FC<
  IIntakeEmailExclusionManagementPanelProps
> = ({ service }) => {
  const toast = useToast();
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
    const isEdit = Boolean(formItem?.id);
    const saved = await viewModel.save(draft, formItem?.id);
    forceRender();
    if (saved) {
      setFormItem(undefined);
      toast.success(isEdit ? "Đã cập nhật quy tắc." : "Đã thêm quy tắc.", {
        title: "Thành công",
      });
    } else if (viewModel.errorMessage) {
      toast.error(viewModel.errorMessage, { title: "Lỗi" });
    }
    return saved;
  };

  const changeStatus = async (): Promise<void> => {
    if (!statusConfirmation) return;
    const isActivating = statusConfirmation.nextIsActive;
    const ruleValue = statusConfirmation.rule.value;
    const saved = await viewModel.setActive(
      statusConfirmation.rule.id,
      statusConfirmation.nextIsActive,
    );
    forceRender();
    if (saved) {
      setStatusConfirmation(undefined);
      toast.success(
        isActivating
          ? `Đã kích hoạt quy tắc ${ruleValue}.`
          : `Đã ngừng quy tắc ${ruleValue}.`,
        { title: "Thành công" },
      );
    } else if (viewModel.errorMessage) {
      toast.error(viewModel.errorMessage, { title: "Lỗi" });
    }
  };

  const actions = (rule: IIntakeEmailExclusionRule): React.ReactNode => (
    <Stack horizontal tokens={{ childrenGap: 8 }} verticalAlign="center" className={styles.actionGroup}>
      <ActionButton
        variant="ghost"
        size={isMobile ? "small" : "medium"}
        label="Chỉnh sửa"
        iconName="Edit"
        className={`${styles.actionButton} ${styles.editActionButton}`}
        title={`Chỉnh sửa ${rule.value}`}
        aria-label={`Chỉnh sửa ${rule.value}`}
        onClick={() => setFormItem(rule)}
      />
      <ActionButton
        variant="ghost"
        size={isMobile ? "small" : "medium"}
        label={rule.isActive ? "Ngừng" : "Kích hoạt"}
        iconName={rule.isActive ? "Blocked2" : "CheckMark"}
        className={`${styles.actionButton} ${rule.isActive ? styles.deactivateActionButton : styles.activateActionButton}`}
        title={rule.isActive ? "Ngừng hoạt động" : "Kích hoạt"}
        aria-label={`${rule.isActive ? "Ngừng" : "Kích hoạt"} ${rule.value}`}
        disabled={viewModel.changingStatusId === rule.id}
        onClick={() =>
          setStatusConfirmation({ rule, nextIsActive: !rule.isActive })
        }
      />
    </Stack>
  );

  const columns: Column<IIntakeEmailExclusionRule>[] = [
    { id: "value", title: "Email / Tên miền", render: (rule) => rule.value, sortAccessor: (rule) => rule.value, width: "26%" },
    { id: "type", title: "Loại", render: (rule) => rule.matchType === "Email" ? "Email" : "Tên miền", width: "12%" },
    { id: "note", title: "Ghi chú", render: (rule) => rule.note || "—", wrapText: true, width: "26%" },
    { id: "status", title: "Trạng thái", render: (rule) => <StatusBadge isActive={rule.isActive} />, width: "16%" },
    { id: "actions", title: "Thao tác", render: actions, width: "20%", pinnable: false },
  ];

  const records = viewModel.filteredRules;
  return (
    <Stack tokens={{ childrenGap: 16 }}>
      <div className={styles.filterBar}>
        <div className={`${styles.filterField} ${styles.searchField}`}>
          <SearchBox
            ariaLabel="Tìm email, tên miền hoặc ghi chú"
            placeholder="Tìm email, tên miền hoặc ghi chú"
            value={viewModel.searchQuery}
            className={styles.searchBox}
            onChange={(_, value) => {
              viewModel.setSearchQuery(value || "");
              forceRender();
            }}
            onClear={() => {
              viewModel.setSearchQuery("");
              forceRender();
            }}
          />
        </div>

        <div className={styles.filterGroup}>
          <div className={`${styles.filterField} ${styles.typeFilter}`}>
            <Dropdown
              ariaLabel="Lọc theo loại"
              selectedKey={viewModel.typeFilter}
              options={TYPE_OPTIONS}
              className={styles.filterDropdown}
              onChange={(_, option) => {
                viewModel.setTypeFilter((option?.key || "ALL") as any);
                forceRender();
              }}
            />
          </div>
          <div className={`${styles.filterField} ${styles.statusFilter}`}>
            <Dropdown
              ariaLabel="Lọc theo trạng thái"
              selectedKey={viewModel.statusFilter}
              options={STATUS_OPTIONS}
              className={styles.filterDropdown}
              onChange={(_, option) => {
                viewModel.setStatusFilter((option?.key || "ALL") as any);
                forceRender();
              }}
            />
          </div>
          {!isMobile && (
            <ActionButton
              variant="full"
              size="medium"
              iconName="Add"
              label="Thêm quy tắc"
              className={styles.createRuleButton}
              disabled={viewModel.isLoading}
              onClick={openCreate}
            />
          )}
        </div>
      </div>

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
          action={
            (viewModel.searchQuery || viewModel.typeFilter !== "ALL" || viewModel.statusFilter !== "ALL")
              ? {
                  label: "Xóa bộ lọc",
                  onClick: () => {
                    viewModel.setSearchQuery("");
                    viewModel.setTypeFilter("ALL");
                    viewModel.setStatusFilter("ALL");
                    forceRender();
                  },
                }
              : undefined
          }
        />
      )}
      {!viewModel.errorMessage && !viewModel.isLoading && records.length > 0 && (
        isMobile ? (
          <Stack className={styles.mobileRuleList} tokens={{ childrenGap: 10 }}>
            {records.map((rule) => (
              <div key={rule.id} className={styles.mobileRuleCard}>
                <Stack tokens={{ childrenGap: 8 }}>
                  <div className={styles.mobileRuleHeader}>
                    <strong className={styles.mobileRuleValue}>{rule.value}</strong>
                    <StatusBadge isActive={rule.isActive} />
                  </div>
                  <div className={styles.mobileRuleField}>
                    <span className={styles.mobileRuleLabel}>Loại:</span>
                    <span className={styles.mobileRuleType}>{rule.matchType === "Email" ? "Email" : "Tên miền"}</span>
                  </div>
                  <div className={styles.mobileRuleField}>
                    <span className={styles.mobileRuleLabel}>Ghi chú:</span>
                    <span className={styles.mobileRuleNote}>{rule.note || "—"}</span>
                  </div>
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
