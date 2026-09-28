import * as React from "react";
import {
  Pivot,
  PivotItem,
  TextField,
  MessageBar,
  MessageBarType,
  Stack,
  Text,
  PrimaryButton,
  DefaultButton,
  IconButton,
  Icon,
  Dropdown,
  IDropdownOption,
  SearchBox,
  TooltipHost,
  getTheme,
  ITextFieldStyleProps,
  ITextFieldStyles,
  ITextField,
} from "@fluentui/react";
import { Modal, ModalButton } from "@core/ui/Modal";
import { ConfirmDialog } from "@core/ui/fields";
import { useToast } from "@core/ui/Toast";
import { useIsMobile } from "@core/hooks";
import { PermissionSet, PermissionAction } from "../../domain/models";
import { inferCategoryFromActionCode } from "../../domain/policies";
import { IPermissionSetRepository, IPermissionActionRepository } from "../../repositories/interfaces";
import { PermissionActionPickerPanel } from "./PermissionActionPickerPanel";
import { toSupportDataAccessMessage } from "@features/supportCore";

export interface IPermissionCatalogModalProps {
  isOpen: boolean;
  onDismiss: () => void;
  setRepo: IPermissionSetRepository;
  actionRepo: IPermissionActionRepository;
  onCatalogChanged?: () => void;
}

const CATEGORY_OPTIONS: IDropdownOption[] = [
  { key: "TKT", text: "TKT — Quản lý Phiếu Hỗ trợ" },
  { key: "INT", text: "INT — Tiếp nhận Yêu cầu" },
  { key: "ADM", text: "ADM — Quản trị Hệ thống" },
  { key: "MDM", text: "MDM — Master Data" },
  { key: "RMA", text: "RMA — Quản lý Bảo hành" },
  { key: "SLA", text: "SLA — Cam kết Chất lượng" },
  { key: "FRM", text: "FRM — Biểu mẫu" },
  { key: "REP", text: "REP — Báo cáo Thống kê" },
];

const ACTION_PICKER_CATEGORIES = CATEGORY_OPTIONS.map((option) => ({
  key: String(option.key),
  label: option.text,
}));

const permissionSetFieldStyles = ({ theme, disabled, hasErrorMessage }: ITextFieldStyleProps): Partial<ITextFieldStyles> => ({
  fieldGroup: {
    height: "34px",
    borderRadius: "6px",
    ...(!disabled && !hasErrorMessage && {
      borderColor: theme.palette.neutralSecondaryAlt,
      selectors: {
        ":hover": { borderColor: theme.palette.neutralSecondary },
        ":focus-within": {
          borderColor: theme.palette.themePrimary,
          boxShadow: `0 0 0 2px ${theme.palette.themeLighter}`,
        },
      },
    }),
  },
});

const permissionSetControlPalette = getTheme().palette;

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  TKT: { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
  INT: { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
  ADM: { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0" },
  MDM: { bg: "#fefce8", text: "#a16207", border: "#fef08a" },
  RMA: { bg: "#fff1f2", text: "#be123c", border: "#fecdd3" },
  SLA: { bg: "#faf5ff", text: "#7e22ce", border: "#e9d5ff" },
  FRM: { bg: "#fff7ed", text: "#c2410c", border: "#ffedd5" },
  REP: { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" },
};

const CATEGORY_DROPDOWN_STYLES = {
  root: {
    height: "34px",
  },
  title: {
    height: "34px",
    lineHeight: "32px",
    borderRadius: "6px",
    borderColor: "#cbd5e1",
    fontSize: "13px",
    backgroundColor: "#ffffff",
    padding: "0 8px",
    display: "flex",
    alignItems: "center",
    selectors: {
      ":hover": {
        borderColor: "#0078d4",
        backgroundColor: "#f8fafc",
      },
      ":focus": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
    },
  },
  dropdown: {
    height: "34px",
  },
  caretDownWrapper: {
    height: "34px",
    lineHeight: "32px",
    color: "#0078d4",
  },
  callout: {
    borderRadius: "8px",
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)",
    border: "1px solid #e2e8f0",
  },
  dropdownItem: {
    minHeight: "36px",
  },
  dropdownItemSelected: {
    minHeight: "36px",
    backgroundColor: "#eff6ff !important",
  },
};

const renderCategoryOption = (option?: IDropdownOption): JSX.Element | null => {
  if (!option) return null;
  const catKey = option.key as string;

  if (catKey === "ALL") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "8px", height: "100%" }}>
        <span
          style={{
            fontSize: "10px",
            fontWeight: 700,
            color: "#475569",
            backgroundColor: "#f1f5f9",
            border: "1px solid #cbd5e1",
            padding: "1px 5px",
            borderRadius: "4px",
            minWidth: "28px",
            textAlign: "center",
            lineHeight: "15px",
          }}
        >
          ALL
        </span>
        <span style={{ fontSize: "13px", fontWeight: 500, color: "#1e293b" }}>Tất cả phân loại</span>
      </div>
    );
  }

  const catStyle = CATEGORY_COLORS[catKey] || { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" };
  const labelParts = option.text.split(" — ");
  const moduleCode = labelParts[0];
  const moduleName = labelParts[1] || option.text;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px", height: "100%" }}>
      <span
        style={{
          fontSize: "10px",
          fontWeight: 700,
          color: catStyle.text,
          backgroundColor: catStyle.bg,
          border: `1px solid ${catStyle.border}`,
          padding: "1px 5px",
          borderRadius: "4px",
          minWidth: "28px",
          textAlign: "center",
          lineHeight: "15px",
        }}
      >
        {moduleCode}
      </span>
      <span style={{ fontSize: "13px", fontWeight: 500, color: "#1e293b" }}>{moduleName}</span>
    </div>
  );
};

const renderCategoryTitle = (options?: IDropdownOption[]): JSX.Element | null => {
  if (!options || options.length === 0) return null;
  const option = options[0];
  const catKey = option.key as string;

  if (catKey === "ALL") {
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", verticalAlign: "middle" }}>
        <span
          style={{
            fontSize: "10px",
            fontWeight: 700,
            color: "#475569",
            backgroundColor: "#f1f5f9",
            border: "1px solid #cbd5e1",
            padding: "1px 5px",
            borderRadius: "3px",
            lineHeight: "14px",
            display: "inline-block",
          }}
        >
          ALL
        </span>
        <span style={{ fontSize: "12px", color: "#1e293b", fontWeight: 500 }}>Tất cả phân loại</span>
      </div>
    );
  }

  const catStyle = CATEGORY_COLORS[catKey] || { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" };
  const labelParts = option.text.split(" — ");
  const moduleCode = labelParts[0];
  const moduleName = labelParts[1] || option.text;

  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", verticalAlign: "middle" }}>
      <span
        style={{
          fontSize: "10px",
          fontWeight: 700,
          color: catStyle.text,
          backgroundColor: catStyle.bg,
          border: `1px solid ${catStyle.border}`,
          padding: "1px 5px",
          borderRadius: "3px",
          lineHeight: "14px",
          display: "inline-block",
        }}
      >
        {moduleCode}
      </span>
      <span style={{ fontSize: "12px", color: "#1e293b", fontWeight: 500 }}>{moduleName}</span>
    </div>
  );
};

export const PermissionCatalogModal: React.FC<IPermissionCatalogModalProps> = ({
  isOpen,
  onDismiss,
  setRepo,
  actionRepo,
  onCatalogChanged,
}) => {
  const isMobile = useIsMobile();
  const { success } = useToast();
  const [activePivot, setActivePivot] = React.useState<string>("sets");
  const [sets, setSets] = React.useState<PermissionSet[]>([]);
  const [actions, setActions] = React.useState<PermissionAction[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [statusMessage, setStatusMessage] = React.useState<{ type: MessageBarType; text: string } | null>(null);

  // Search & Filter state
  const [actionSearch, setActionSearch] = React.useState<string>("");
  const [actionCategoryFilter, setActionCategoryFilter] = React.useState<string>("ALL");

  // Form states for Permission Set (Create / Edit)
  const [isFormSetOpen, setIsFormSetOpen] = React.useState<boolean>(false);
  const [editingSetCode, setEditingSetCode] = React.useState<string | null>(null);
  const [setCode, setSetCode] = React.useState<string>("");
  const [setTitle, setSetTitle] = React.useState<string>("");
  const [setDescription, setSetDescription] = React.useState<string>("");
  const [selectedActionCodes, setSelectedActionCodes] = React.useState<string[]>([]);
  const [isActionCodePanelOpen, setActionCodePanelOpen] = React.useState(false);
  const formSetRef = React.useRef<HTMLDivElement>(null);
  const setCodeInputRef = React.useRef<ITextField>(null);
  const setTitleInputRef = React.useRef<ITextField>(null);

  // Form states for Permission Action (Create / Edit)
  const [isFormActionOpen, setIsFormActionOpen] = React.useState<boolean>(false);
  const [editingActionCode, setEditingActionCode] = React.useState<string | null>(null);
  const [actionCode, setActionCode] = React.useState<string>("");
  const [actionTitle, setActionTitle] = React.useState<string>("");
  const formActionRef = React.useRef<HTMLDivElement>(null);
  const actionCodeInputRef = React.useRef<ITextField>(null);
  const actionTitleInputRef = React.useRef<ITextField>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = React.useState<{
    type: 'SET' | 'ACTION';
    code: string;
  } | null>(null);

  const loadCatalogData = React.useCallback(async () => {
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const [fetchedSets, fetchedActions] = await Promise.all([
        setRepo.getPermissionSets(),
        actionRepo.getActions(),
      ]);
      setSets(fetchedSets);
      setActions(fetchedActions);
    } catch (err: any) {
      setStatusMessage({
        type: MessageBarType.error,
        text: toSupportDataAccessMessage(err, "Không thể tải danh mục phân quyền", "Ma trận phân quyền"),
      });
    } finally {
      setIsLoading(false);
    }
  }, [setRepo, actionRepo]);

  React.useEffect(() => {
    if (isOpen) {
      loadCatalogData();
      resetSetForm();
      resetActionForm();
      setActionSearch("");
      setActionCategoryFilter("ALL");
      setStatusMessage(null);
    }
  }, [isOpen, loadCatalogData]);

  const clearSetInputs = () => {
    setEditingSetCode(null);
    setSetCode("");
    setSetTitle("");
    setSetDescription("");
    setSelectedActionCodes([]);
    setActionCodePanelOpen(false);
  };

  const resetSetForm = () => {
    clearSetInputs();
    setIsFormSetOpen(false);
  };

  const clearActionInputs = () => {
    setEditingActionCode(null);
    setActionCode("");
    setActionTitle("");
  };

  const resetActionForm = () => {
    clearActionInputs();
    setIsFormActionOpen(false);
  };

  const scrollToFormAndFocus = React.useCallback(
    (
      containerRef: React.RefObject<HTMLDivElement>,
      inputRef?: React.RefObject<ITextField>,
    ) => {
      window.setTimeout(() => {
        if (containerRef.current) {
          let scrollParent: HTMLElement | null = containerRef.current.parentElement;
          while (scrollParent && scrollParent !== document.body) {
            const style = window.getComputedStyle(scrollParent);
            if (style.overflowY === "auto" || style.overflowY === "scroll") {
              break;
            }
            scrollParent = scrollParent.parentElement;
          }

          if (scrollParent) {
            scrollParent.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            containerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }
        if (inputRef?.current) {
          inputRef.current.focus();
        }
      }, 50);
    },
    [],
  );

  const handleOpenNewSetForm = () => {
    clearSetInputs();
    setIsFormSetOpen(true);
    scrollToFormAndFocus(formSetRef, setCodeInputRef);
  };

  const handleOpenEditSetForm = (set: PermissionSet) => {
    setEditingSetCode(set.permissionSetCode);
    setSetCode(set.permissionSetCode);
    setSetTitle(set.title);
    setSetDescription(set.description || "");
    setSelectedActionCodes(set.actionCodes || []);
    setIsFormSetOpen(true);
    scrollToFormAndFocus(formSetRef, setTitleInputRef);
  };

  const handleSaveSet = async (): Promise<void> => {
    setStatusMessage(null);
    const code = setCode.trim();
    const title = setTitle.trim();

    if (!code || !title) {
      setStatusMessage({
        type: MessageBarType.error,
        text: "Vui lòng nhập đầy đủ Mã Tập quyền và Tên Tập quyền.",
      });
      return;
    }

    setIsLoading(true);
    try {
      if (editingSetCode) {
        const updated = await setRepo.updatePermissionSet(editingSetCode, {
          title,
          description: setDescription.trim(),
          actionCodes: selectedActionCodes,
        });
        setSets((prev) => prev.map((s) => (s.permissionSetCode === editingSetCode ? updated : s)));
        success(`Đã cập nhật thành công Tập quyền "${code}"!`);
        setStatusMessage(null);
        resetSetForm();
      } else {
        const created = await setRepo.createPermissionSet({
          permissionSetCode: code,
          title,
          description: setDescription.trim(),
          actionCodes: selectedActionCodes,
        });
        setSets((prev) => [created, ...prev]);
        success(`Đã lưu thành công Tập quyền "${created.permissionSetCode}"!`);
        setStatusMessage(null);
        clearSetInputs();
      }
      if (onCatalogChanged) onCatalogChanged();
    } catch (err: any) {
      setStatusMessage({
        type: MessageBarType.error,
        text: toSupportDataAccessMessage(err, "Lỗi khi lưu Tập quyền", "Ma trận phân quyền"),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSet = (code: string): void => {
    setDeleteTarget({ type: 'SET', code });
  };

  const handleDeleteAction = (code: string): void => {
    setDeleteTarget({ type: 'ACTION', code });
  };

  const handleConfirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return;

    const { type, code } = deleteTarget;
    setIsLoading(true);
    try {
      if (type === 'SET') {
        await setRepo.deletePermissionSet(code);
        setSets((prev) => prev.filter((s) => s.permissionSetCode !== code));
        success(`Đã xóa Tập quyền "${code}" khỏi danh mục!`);
      } else {
        await actionRepo.deleteAction(code);
        setActions((prev) => prev.filter((a) => a.actionCode !== code));
        success(`Đã xóa Mã Hành động "${code}" khỏi danh mục!`);
      }
      if (onCatalogChanged) onCatalogChanged();
      setDeleteTarget(null);
    } catch (err: any) {
      setStatusMessage({
        type: MessageBarType.error,
        text: toSupportDataAccessMessage(
          err,
          `Lỗi khi xóa ${type === 'SET' ? 'Tập quyền' : 'Mã Hành động'}`,
          "Ma trận phân quyền",
        ),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenNewActionForm = () => {
    clearActionInputs();
    setIsFormActionOpen(true);
    scrollToFormAndFocus(formActionRef, actionCodeInputRef);
  };

  const handleOpenEditActionForm = (act: PermissionAction) => {
    setEditingActionCode(act.actionCode);
    setActionCode(act.actionCode);
    setActionTitle(act.title);
    setIsFormActionOpen(true);
    scrollToFormAndFocus(formActionRef, actionTitleInputRef);
  };

  const handleSaveAction = async (): Promise<void> => {
    setStatusMessage(null);
    const code = actionCode.trim();
    const title = actionTitle.trim();

    if (!code) {
      setStatusMessage({
        type: MessageBarType.error,
        text: "Vui lòng nhập Mã Hành động.",
      });
      return;
    }

    setIsLoading(true);
    try {
      if (editingActionCode) {
        const updated = await actionRepo.updateAction(editingActionCode, {
          title: title || code,
        });
        setActions((prev) => prev.map((a) => (a.actionCode === editingActionCode ? updated : a)));
        success(`Đã cập nhật Mã Hành động "${code}"!`);
        setStatusMessage(null);
        resetActionForm();
      } else {
        const created = await actionRepo.createAction({
          actionCode: code,
          title: title || code,
        });
        setActions((prev) => [created, ...prev]);
        success(`Đã lưu thành công Mã Hành động "${created.actionCode}"!`);
        setStatusMessage(null);
        clearActionInputs();
      }
      if (onCatalogChanged) onCatalogChanged();
    } catch (err: any) {
      setStatusMessage({
        type: MessageBarType.error,
        text: toSupportDataAccessMessage(err, "Lỗi khi lưu Mã Hành động", "Ma trận phân quyền"),
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Filter actions
  const filteredActions = actions.filter((act) => {
    const matchesSearch =
      !actionSearch.trim() ||
      act.actionCode.toLowerCase().includes(actionSearch.toLowerCase()) ||
      act.title.toLowerCase().includes(actionSearch.toLowerCase());
    const matchesCat = actionCategoryFilter === "ALL" || act.category === actionCategoryFilter;
    return matchesSearch && matchesCat;
  });

  // Group actions by category for Set action picker
  const actionsByCategory = React.useMemo(() => {
    const map: Record<string, PermissionAction[]> = {};
    CATEGORY_OPTIONS.forEach((opt) => {
      map[opt.key as string] = [];
    });
    actions.forEach((act) => {
      const cat = act.category || "ADM";
      if (!map[cat]) map[cat] = [];
      map[cat].push(act);
    });
    return map;
  }, [actions]);

  const modalFooter = (
    <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
      <ModalButton
        variant="ghost"
        onClick={onDismiss}
        style={{
          borderRadius: "6px",
          height: "36px",
          padding: "0 16px",
          fontSize: "13px",
          fontWeight: 600,
          backgroundColor: "#f8fafc",
          color: "#475569",
          border: "1px solid #cbd5e1",
        }}
      >
        Đóng
      </ModalButton>
    </Stack>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onDismiss}
      title="Cấu hình Danh mục Tập quyền & Mã Hành động"
      headerIcon="Shield"
      size="xlarge"
      minWidth={isMobile ? undefined : "960px"}
      footer={modalFooter}
    >
      <Stack tokens={{ childrenGap: 12 }}>
        <style>{`
          .adm-dropdown-callout,
          .adm-dropdown-callout *,
          .adm-dropdown-callout [data-is-scrollable="true"],
          .adm-dropdown-callout .ms-Dropdown-items {
            scrollbar-width: thin !important;
            scrollbar-color: #cbd5e1 transparent !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar,
          .adm-dropdown-callout *::-webkit-scrollbar {
            width: 6px !important;
            height: 6px !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-button,
          .adm-dropdown-callout *::-webkit-scrollbar-button {
            display: none !important;
            height: 0 !important;
            width: 0 !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-track,
          .adm-dropdown-callout *::-webkit-scrollbar-track {
            background: transparent !important;
            border-radius: 4px !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-thumb,
          .adm-dropdown-callout *::-webkit-scrollbar-thumb {
            background: #cbd5e1 !important;
            border-radius: 4px !important;
            transition: background 0.2s ease !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-thumb:hover,
          .adm-dropdown-callout *::-webkit-scrollbar-thumb:hover {
            background: #0078d4 !important;
          }
        `}</style>
        {!isMobile && (
          <Text style={{ fontSize: "13px", color: "#64748b", display: "block" }}>
            Khai báo và quản lý các Tập quyền / Vai trò hệ thống và Danh mục Mã Hành động hạt nhân.
          </Text>
        )}

        {statusMessage && (
          <MessageBar messageBarType={statusMessage.type} isMultiline={false} onDismiss={() => setStatusMessage(null)}>
            {statusMessage.text}
          </MessageBar>
        )}

        <Pivot
          selectedKey={activePivot}
          styles={{
            root: { borderBottom: "1px solid #e2e8f0", width: "100%", boxSizing: "border-box", display: "flex", position: "relative" },
            link: {
              height: "44px",
              lineHeight: "44px",
              marginBottom: "-1px",
              borderBottom: "3px solid transparent",
              boxSizing: "border-box",
              selectors: {
                ":hover": { backgroundColor: "#f8fafc", color: "#0078d4" },
                ":before": { display: "none" },
              },
            },
            linkIsSelected: {
              height: "44px",
              lineHeight: "44px",
              marginBottom: "-1px",
              borderBottom: "3px solid #0078d4 !important",
              color: "#0078d4",
              fontWeight: 600,
              boxSizing: "border-box",
              selectors: {
                ":before": { display: "none !important" },
                ":hover": { backgroundColor: "#f8fafc", color: "#0078d4" },
              },
            },
          }}
          onLinkClick={(item) => item && setActivePivot(item.props.itemKey || "sets")}
        >
          {/* TAB 1: DANH MỤC TẬP QUYỀN */}
          <PivotItem headerText="Danh mục Tập quyền" itemIcon="Shield" itemKey="sets">
            <Stack tokens={{ childrenGap: 12 }} style={{ paddingTop: "12px" }}>
              <Stack
                horizontal={!isMobile}
                horizontalAlign="space-between"
                verticalAlign={isMobile ? "stretch" : "center"}
                tokens={{ childrenGap: 8 }}
                style={{ width: "100%" }}
              >
                <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b" }}>
                  Danh sách Vai trò / Tập quyền ({sets.length})
                </Text>
                {!isFormSetOpen && (
                  <PrimaryButton
                    iconProps={{ iconName: "Add" }}
                    onClick={handleOpenNewSetForm}
                    styles={{
                      root: {
                        height: "34px",
                        borderRadius: "6px",
                        backgroundColor: "#0078d4",
                        fontSize: "12px",
                        width: isMobile ? "100%" : "auto",
                      },
                    }}
                  >
                    Thêm Tập quyền Mới
                  </PrimaryButton>
                )}
              </Stack>

              {/* Form Tạo/Sửa Tập quyền */}
              {isFormSetOpen && (
                <div ref={formSetRef} style={{ backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "14px" }}>
                  <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }} style={{ marginBottom: "10px" }}>
                    <Icon iconName={editingSetCode ? "Edit" : "Add"} style={{ color: "#0078d4", fontSize: "14px" }} />
                    <Text style={{ fontSize: "13px", fontWeight: 600, color: "#0078d4" }}>
                      {editingSetCode ? `Chỉnh sửa Tập quyền: ${editingSetCode}` : "Thêm Tập quyền / Vai trò Mới"}
                    </Text>
                  </Stack>
                  <Stack tokens={{ childrenGap: 10 }}>
                    <Stack horizontal={!isMobile} tokens={{ childrenGap: 12 }}>
                      <Stack.Item grow={1} style={{ width: isMobile ? "100%" : "auto" }}>
                        <TextField
                          componentRef={setCodeInputRef}
                          placeholder="Ví dụ: MDM_ADMIN, TL_L2"
                          value={setCode}
                          disabled={!!editingSetCode}
                          onChange={(_, val) => setSetCode(val || "")}
                          onRenderLabel={() => (
                            <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                              Mã Tập quyền <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
                            </Text>
                          )}
                          styles={permissionSetFieldStyles}
                        />
                      </Stack.Item>
                      <Stack.Item grow={1} style={{ width: isMobile ? "100%" : "auto" }}>
                        <TextField
                          componentRef={setTitleInputRef}
                          placeholder="Ví dụ: Quản trị viên Master Data MDM"
                          value={setTitle}
                          onChange={(_, val) => setSetTitle(val || "")}
                          onRenderLabel={() => (
                            <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                              Tên Tập quyền <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
                            </Text>
                          )}
                          styles={permissionSetFieldStyles}
                        />
                      </Stack.Item>
                    </Stack>

                    <TextField
                      label="Mô tả vai trò & trách nhiệm"
                      onRenderLabel={() => (
                        <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                          Mô tả vai trò &amp; trách nhiệm
                        </Text>
                      )}
                      placeholder="Mô tả phạm vi quyền hạn của tập quyền này"
                      value={setDescription}
                      onChange={(_, val) => setSetDescription(val || "")}
                      styles={permissionSetFieldStyles}
                    />

                    {/* Nút mở Panel chọn Action Codes */}
                    <div>
                      <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                        Quyền thao tác thuộc tập quyền:
                      </Text>
                      <DefaultButton
                        iconProps={{ iconName: "MultiSelect" }}
                        text={`Chọn quyền thao tác (${selectedActionCodes.length} đã chọn)`}
                        onClick={() => setActionCodePanelOpen(true)}
                        styles={{
                          root: {
                            height: "34px", borderRadius: "6px", width: "100%", justifyContent: "flex-start",
                            borderColor: permissionSetControlPalette.neutralSecondaryAlt,
                            selectors: {
                              ":focus-visible": {
                                borderColor: permissionSetControlPalette.themePrimary,
                                boxShadow: `0 0 0 2px ${permissionSetControlPalette.themeLighter}`,
                              },
                            },
                          },
                          rootHovered: { borderColor: permissionSetControlPalette.neutralSecondary },
                        }}
                      />
                    </div>

                    {/* Panel chọn Action Codes */}
                    <PermissionActionPickerPanel
                      actionsByCategory={actionsByCategory}
                      categories={ACTION_PICKER_CATEGORIES}
                      isOpen={isActionCodePanelOpen}
                      onApply={(actionCodes) => {
                        setSelectedActionCodes(actionCodes);
                        setActionCodePanelOpen(false);
                      }}
                      onDismiss={() => setActionCodePanelOpen(false)}
                      value={selectedActionCodes}
                    />

                    <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ marginTop: "10px" }}>
                      <DefaultButton
                        onClick={resetSetForm}
                        styles={{ root: { height: "32px", borderRadius: "6px" } }}
                      >
                        Hủy
                      </DefaultButton>
                      <PrimaryButton
                        onClick={handleSaveSet}
                        disabled={isLoading}
                        styles={{ root: { height: "32px", borderRadius: "6px", backgroundColor: "#0078d4" } }}
                      >
                        {editingSetCode ? "Cập nhật Tập quyền" : "Lưu Tập quyền"}
                      </PrimaryButton>
                    </Stack>
                  </Stack>
                </div>
              )}

              {/* List Danh sách Tập quyền (Card List cho Mobile, Table cho Desktop) */}
              {isMobile ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {sets.map((s) => {
                    const count = s.actionCodes?.length || 0;
                    const actionTooltip = s.actionCodes?.join(", ") || "Chưa gán hành động nào";

                    return (
                      <div
                        key={s.permissionSetCode}
                        style={{
                          backgroundColor: "#ffffff",
                          border: "1px solid #cbd5e1",
                          borderRadius: "8px",
                          padding: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.03)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ backgroundColor: "#eff6ff", color: "#0078d4", fontWeight: 600, padding: "2px 8px", borderRadius: "4px", border: "1px solid #bfdbfe", fontSize: "12px" }}>
                            {s.permissionSetCode}
                          </span>
                          <TooltipHost content={actionTooltip}>
                            <span style={{ backgroundColor: count > 0 ? "#f0fdf4" : "#f1f5f9", color: count > 0 ? "#166534" : "#94a3b8", fontSize: "11px", fontWeight: 600, padding: "2px 6px", borderRadius: "4px", border: `1px solid ${count > 0 ? "#bbf7d0" : "#cbd5e1"}` }}>
                              {count} hành động
                            </span>
                          </TooltipHost>
                        </div>
                        <div style={{ fontWeight: 600, fontSize: "14px", color: "#0f172a" }}>
                          {s.title}
                        </div>
                        {s.description && (
                          <div style={{ fontSize: "12px", color: "#64748b", lineHeight: "1.4" }}>
                            {s.description}
                          </div>
                        )}
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid #f1f5f9", marginTop: "4px" }}>
                          <DefaultButton
                            text="Chỉnh sửa"
                            iconProps={{ iconName: "Edit" }}
                            onClick={() => handleOpenEditSetForm(s)}
                            styles={{ root: { height: "32px", fontSize: "12px", borderRadius: "6px" } }}
                          />
                          <DefaultButton
                            text="Xóa"
                            iconProps={{ iconName: "Delete" }}
                            onClick={() => handleDeleteSet(s.permissionSetCode)}
                            styles={{ root: { height: "32px", fontSize: "12px", borderRadius: "6px", color: "#ef4444", borderColor: "#fca5a5" } }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {sets.length === 0 && (
                    <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                      Chưa có tập quyền nào trong danh mục.
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ border: "1px solid #cbd5e1", borderRadius: "8px", overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ backgroundColor: "#f1f5f9", textAlign: "left", color: "#475569" }}>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, width: "210px" }}>Mã Tập quyền</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, width: "240px" }}>Tên Tập quyền</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, width: "160px" }}>Hành động được gán</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600 }}>Mô tả</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, textAlign: "right", width: "90px" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sets.map((s) => {
                        const count = s.actionCodes?.length || 0;
                        const actionTooltip = s.actionCodes?.join(", ") || "Chưa gán hành động nào";

                        return (
                          <tr key={s.permissionSetCode} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "10px 12px" }}>
                              <span style={{ backgroundColor: "#eff6ff", color: "#0078d4", fontWeight: 600, padding: "2px 8px", borderRadius: "4px", border: "1px solid #bfdbfe", fontSize: "12px" }}>
                                {s.permissionSetCode}
                              </span>
                            </td>
                            <td style={{ padding: "10px 12px", fontWeight: 600, color: "#0f172a" }}>{s.title}</td>
                            <td style={{ padding: "10px 12px" }}>
                              <TooltipHost content={actionTooltip}>
                                <span style={{ backgroundColor: count > 0 ? "#f0fdf4" : "#f1f5f9", color: count > 0 ? "#166534" : "#94a3b8", fontSize: "11px", fontWeight: 600, padding: "2px 6px", borderRadius: "4px", border: `1px solid ${count > 0 ? "#bbf7d0" : "#cbd5e1"}` }}>
                                  {count} hành động
                                </span>
                              </TooltipHost>
                            </td>
                            <td style={{ padding: "10px 12px", color: "#64748b" }}>{s.description || "—"}</td>
                            <td style={{ padding: "10px 12px", textAlign: "right" }}>
                              <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 4 }}>
                                <IconButton
                                  iconProps={{ iconName: "Edit" }}
                                  title="Sửa tập quyền"
                                  onClick={() => handleOpenEditSetForm(s)}
                                  styles={{ root: { width: "28px", height: "28px" } }}
                                />
                                <IconButton
                                  iconProps={{ iconName: "Delete" }}
                                  title="Xóa tập quyền"
                                  onClick={() => handleDeleteSet(s.permissionSetCode)}
                                  styles={{ root: { width: "28px", height: "28px", color: "#ef4444" } }}
                                />
                              </Stack>
                            </td>
                          </tr>
                        );
                      })}
                      {sets.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ padding: "20px", textAlign: "center", color: "#94a3b8" }}>
                            Chưa có tập quyền nào trong danh mục.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </Stack>
          </PivotItem>

          {/* TAB 2: DANH MỤC MÃ HÀNH ĐỘNG */}
          <PivotItem headerText="Danh mục Mã Hành động" itemIcon="LightningBolt" itemKey="actions">
            <Stack tokens={{ childrenGap: 12 }} style={{ paddingTop: "12px" }}>
              <Stack
                horizontal={!isMobile}
                horizontalAlign="space-between"
                verticalAlign={isMobile ? "stretch" : "center"}
                tokens={{ childrenGap: 8 }}
                style={{ width: "100%" }}
              >
                <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b" }}>
                  Danh sách Mã Hành động ({filteredActions.length} / {actions.length})
                </Text>
                {!isFormActionOpen && (
                  <PrimaryButton
                    iconProps={{ iconName: "Add" }}
                    onClick={handleOpenNewActionForm}
                    styles={{
                      root: {
                        height: "34px",
                        borderRadius: "6px",
                        backgroundColor: "#0078d4",
                        fontSize: "12px",
                        width: isMobile ? "100%" : "auto",
                      },
                    }}
                  >
                    Khai báo Hành động Mới
                  </PrimaryButton>
                )}
              </Stack>

              {/* Form Tạo/Sửa Mã Hành động */}
              {isFormActionOpen && (
                <div ref={formActionRef} style={{ backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "14px" }}>
                  <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }} style={{ marginBottom: "10px" }}>
                    <Icon iconName={editingActionCode ? "Edit" : "LightningBolt"} style={{ color: "#0078d4", fontSize: "14px" }} />
                    <Text style={{ fontSize: "13px", fontWeight: 600, color: "#0078d4" }}>
                      {editingActionCode ? `Chỉnh sửa Mã Hành động: ${editingActionCode}` : "Khai báo Mã Hành động Mới"}
                    </Text>
                  </Stack>
                  <Stack tokens={{ childrenGap: 10 }}>
                    <TextField
                      componentRef={actionCodeInputRef}
                      placeholder="Ví dụ: mdm.view_catalog, knowledge.publish"
                      value={actionCode}
                      disabled={!!editingActionCode}
                      onChange={(_, val) => setActionCode(val || "")}
                      onRenderLabel={() => (
                        <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                          Mã Hành động <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
                        </Text>
                      )}
                      styles={{ fieldGroup: { height: "34px", borderRadius: "6px" } }}
                    />

                    <TextField
                      componentRef={actionTitleInputRef}
                      label="Mô tả chức năng hành động"
                      placeholder="Ví dụ: Cho phép xem danh mục Master Data"
                      value={actionTitle}
                      onChange={(_, val) => setActionTitle(val || "")}
                      styles={{ fieldGroup: { height: "34px", borderRadius: "6px" } }}
                    />

                    <Dropdown
                      label="Phân loại"
                      selectedKey={inferCategoryFromActionCode(actionCode)}
                      options={CATEGORY_OPTIONS}
                      disabled={true}
                      calloutProps={{ className: "adm-dropdown-callout" }}
                      onRenderOption={renderCategoryOption}
                      onRenderTitle={renderCategoryTitle}
                      styles={{
                        ...CATEGORY_DROPDOWN_STYLES,
                        root: { height: "34px" },
                        title: { ...CATEGORY_DROPDOWN_STYLES.title, backgroundColor: "#f1f5f9", borderColor: "#e2e8f0", color: "#94a3b8" }
                      }}
                    />

                    <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ marginTop: "10px" }}>
                      <DefaultButton
                        onClick={resetActionForm}
                        styles={{ root: { height: "32px", borderRadius: "6px" } }}
                      >
                        Hủy
                      </DefaultButton>
                      <PrimaryButton
                        onClick={handleSaveAction}
                        disabled={isLoading}
                        styles={{ root: { height: "32px", borderRadius: "6px", backgroundColor: "#0078d4" } }}
                      >
                        {editingActionCode ? "Cập nhật Hành động" : "Lưu Mã Hành động"}
                      </PrimaryButton>
                    </Stack>
                  </Stack>
                </div>
              )}

              {/* Toolbar Tìm kiếm & Filter */}
              <Stack horizontal={!isMobile} tokens={{ childrenGap: 8 }} verticalAlign="center" style={{ width: "100%" }}>
                <Stack.Item grow={1} style={{ width: isMobile ? "100%" : "auto" }}>
                  <SearchBox
                    placeholder="Tìm theo Mã hoặc Tên hành động..."
                    value={actionSearch}
                    onChange={(_, val) => setActionSearch(val || "")}
                    styles={{ root: { height: "32px", borderRadius: "6px" } }}
                  />
                </Stack.Item>
                <Stack.Item style={{ width: isMobile ? "100%" : "220px" }}>
                  <Dropdown
                    placeholder="Lọc theo Module"
                    selectedKey={actionCategoryFilter}
                    options={[{ key: "ALL", text: "Tất cả phân loại" }, ...CATEGORY_OPTIONS]}
                    calloutProps={{ className: "adm-dropdown-callout" }}
                    onChange={(_, opt) => opt && setActionCategoryFilter(opt.key as string)}
                    onRenderOption={renderCategoryOption}
                    onRenderTitle={renderCategoryTitle}
                    styles={CATEGORY_DROPDOWN_STYLES}
                  />
                </Stack.Item>
              </Stack>

              {/* List Danh sách Mã Hành động (Card List cho Mobile, Table cho Desktop) */}
              {isMobile ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {filteredActions.map((act) => {
                    const catStyle = CATEGORY_COLORS[act.category] || CATEGORY_COLORS.REP;

                    return (
                      <div
                        key={act.actionCode}
                        style={{
                          backgroundColor: "#ffffff",
                          border: "1px solid #cbd5e1",
                          borderRadius: "8px",
                          padding: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.03)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontFamily: "Consolas, monospace", backgroundColor: "#f1f5f9", color: "#0f172a", fontWeight: 600, padding: "2px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "12px" }}>
                            {act.actionCode}
                          </span>
                          <span style={{ fontSize: "11px", fontWeight: 700, color: catStyle.text, backgroundColor: catStyle.bg, border: `1px solid ${catStyle.border}`, padding: "2px 8px", borderRadius: "4px" }}>
                            {act.category || "ADM"}
                          </span>
                        </div>
                        <div style={{ fontSize: "13px", color: "#1e293b", fontWeight: 500 }}>
                          {act.title}
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid #f1f5f9", marginTop: "4px" }}>
                          <DefaultButton
                            text="Chỉnh sửa"
                            iconProps={{ iconName: "Edit" }}
                            onClick={() => handleOpenEditActionForm(act)}
                            styles={{ root: { height: "32px", fontSize: "12px", borderRadius: "6px" } }}
                          />
                          <DefaultButton
                            text="Xóa"
                            iconProps={{ iconName: "Delete" }}
                            onClick={() => handleDeleteAction(act.actionCode)}
                            styles={{ root: { height: "32px", fontSize: "12px", borderRadius: "6px", color: "#ef4444", borderColor: "#fca5a5" } }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {filteredActions.length === 0 && (
                    <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                      Không tìm thấy mã hành động nào phù hợp.
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ border: "1px solid #cbd5e1", borderRadius: "8px", overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ backgroundColor: "#f1f5f9", textAlign: "left", color: "#475569" }}>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, width: "240px" }}>Mã Hành động</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600 }}>Tên / Mô tả Chức năng</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, width: "160px" }}>Phân loại</th>
                        <th style={{ padding: "10px 12px", borderBottom: "1px solid #cbd5e1", fontWeight: 600, textAlign: "right", width: "90px" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredActions.map((act) => {
                        const catStyle = CATEGORY_COLORS[act.category] || CATEGORY_COLORS.REP;

                        return (
                          <tr key={act.actionCode} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "10px 12px" }}>
                              <span style={{ fontFamily: "Consolas, monospace", backgroundColor: "#f1f5f9", color: "#0f172a", fontWeight: 600, padding: "2px 8px", borderRadius: "4px", border: "1px solid #cbd5e1", fontSize: "12px" }}>
                                {act.actionCode}
                              </span>
                            </td>
                            <td style={{ padding: "10px 12px", color: "#1e293b", fontWeight: 500 }}>{act.title}</td>
                            <td style={{ padding: "10px 12px" }}>
                              <span style={{ fontSize: "11px", fontWeight: 700, color: catStyle.text, backgroundColor: catStyle.bg, border: `1px solid ${catStyle.border}`, padding: "2px 8px", borderRadius: "4px" }}>
                                {act.category || "ADM"}
                              </span>
                            </td>
                            <td style={{ padding: "10px 12px", textAlign: "right" }}>
                              <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 4 }}>
                                <IconButton
                                  iconProps={{ iconName: "Edit" }}
                                  title="Sửa mã hành động"
                                  onClick={() => handleOpenEditActionForm(act)}
                                  styles={{ root: { width: "28px", height: "28px" } }}
                                />
                                <IconButton
                                  iconProps={{ iconName: "Delete" }}
                                  title="Xóa mã hành động"
                                  onClick={() => handleDeleteAction(act.actionCode)}
                                  styles={{ root: { width: "28px", height: "28px", color: "#ef4444" } }}
                                />
                              </Stack>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredActions.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ padding: "20px", textAlign: "center", color: "#94a3b8" }}>
                            Không tìm thấy mã hành động nào phù hợp.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </Stack>
          </PivotItem>
        </Pivot>
      </Stack>

      {deleteTarget && (
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title={deleteTarget.type === 'SET' ? "Xác nhận xóa Tập quyền" : "Xác nhận xóa Mã Hành động"}
          subText={`Bạn có chắc chắn muốn xóa ${
            deleteTarget.type === 'SET' ? 'Tập quyền' : 'Mã Hành động'
          } "${deleteTarget.code}" không? Thao tác này không thể hoàn tác.`}
          confirmLabel={isLoading ? "Đang xóa..." : "Xóa"}
          cancelLabel="Hủy bỏ"
          confirmDisabled={isLoading}
          cancelDisabled={isLoading}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </Modal>
  );
};
