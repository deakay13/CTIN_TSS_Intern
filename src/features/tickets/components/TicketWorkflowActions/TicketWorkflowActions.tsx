import * as React from "react";
import { DefaultButton, PrimaryButton, type IButtonStyles } from "@fluentui/react/lib/Button";
import { Checkbox } from "@fluentui/react/lib/Checkbox";
import {
  ContextualMenuItemType,
  DirectionalHint,
  type IContextualMenuItem,
  type IContextualMenuStyles,
} from "@fluentui/react/lib/ContextualMenu";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import { SidePanel } from "@core/ui/SidePanel";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import type { ITicketResolutionContent, ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketWorkflowFormGateway } from "../../contracts/ITicketDependencyGateways";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { TicketManualMilestone } from "../TicketActionPanel/TicketMilestoneForm";
import type { ITicketScopeCorrectionValues } from "../TicketActionPanel/TicketScopeCorrectionForm";
import type { IUpdateTicketMetadataValues } from "../TicketActionPanel/TicketMetadataEditForm";

import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "../../models/ITicketTriage";
import type { ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import type { IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import { TicketActionPanel, type ITicketAssignmentSubmissionResult, type ITicketMutationResult, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import { getTicketStatusAction, getTicketStatusActionLabel, type TicketStatusAction } from "../TicketActionPanel/TicketStatusAction";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketWorkflowActions.module.scss";

const contextualMenuStyles: Partial<IContextualMenuStyles> = {
  root: {
    minWidth: 0,
  },
  container: {
    borderRadius: 8,
    border: "none",
    backgroundColor: "#ffffff",
    maxWidth: "calc(100vw - 32px)",
  },
  list: {
    padding: "4px 0",
  },
  subComponentStyles: {
    callout: {},
    menuItem: {
      root: {
        height: 36,
        lineHeight: "36px",
        borderRadius: 6,
        padding: "0 14px",
        color: "#334155",
        fontSize: 13,
        fontWeight: 500,
        selectors: {
          ":hover": {
            backgroundColor: "#eff6ff",
            color: "#0078d4",
          },
          ":hover .ms-ContextualMenu-icon": {
            color: "#0078d4",
          },
          "&.destructive-action-item": {
            color: "#dc2626",
          },
          "&.destructive-action-item .ms-ContextualMenu-icon": {
            color: "#dc2626",
          },
          "&.destructive-action-item:hover": {
            backgroundColor: "#fef2f2",
            color: "#dc2626",
          },
          "&.destructive-action-item:hover .ms-ContextualMenu-icon": {
            color: "#dc2626",
          },
          "&.apply-action-item": {
            alignItems: "center",
            backgroundColor: "#0078d4",
            border: "1px solid #0078d4",
            boxSizing: "border-box",
            color: "#ffffff",
            display: "flex",
            fontWeight: 600,
            justifyContent: "center",
            margin: "8px 8px 4px auto",
            minWidth: 76,
            padding: "0 12px",
            textAlign: "center",
            width: "fit-content",
          },
          "&.apply-action-item .ms-ContextualMenu-itemText": {
            color: "#ffffff",
          },
          "&.apply-action-item:hover": {
            backgroundColor: "#106ebe",
            borderColor: "#106ebe",
            color: "#ffffff",
          },
          "&.apply-action-item:hover .ms-ContextualMenu-itemText": {
            color: "#ffffff",
          },
        },
      },
    },
  },
};

const calloutStyles = {
  root: {
    borderRadius: 8,
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.04)",
    border: "1px solid #e2e8f0",
    overflow: "hidden" as const,
  },
  calloutMain: {
    borderRadius: 8,
    padding: "4px",
    backgroundColor: "#ffffff",
  },
};

const moreButtonStyles: IButtonStyles = {
  root: {
    height: 32,
    borderRadius: 4,
    border: "1px solid #d1d5db",
    backgroundColor: "#ffffff",
    color: "#334155",
    fontSize: 13,
    fontWeight: 600,
    padding: "0 12px",
    display: "inline-flex",
    alignItems: "center",
    transition: "all 0.15s ease",
  },
  rootHovered: {
    backgroundColor: "#f8fafc",
    borderColor: "#94a3b8",
    color: "#0f172a",
  },
  rootPressed: {
    backgroundColor: "#f1f5f9",
  },
  icon: {
    color: "#475569",
    fontSize: 13,
    marginRight: 6,
  },
  menuIcon: {
    color: "#64748b",
    fontSize: 11,
    marginLeft: 6,
  },
};

const ACTION_PREFERENCES_KEY = "tss:tickets:detail:workflow-actions";
const DEFAULT_ACTION_KEYS = ["status", "assign", "resolve"];

interface IConfigurableAction {
  key: string;
  label: string;
  iconName: string;
  disabled: boolean;
  loading?: boolean;
  destructive?: boolean;
  invoke(): void;
}

const loadSelectedActionKeys = (): string[] => {
  if (typeof window === "undefined") return DEFAULT_ACTION_KEYS;
  try {
    const stored = JSON.parse(window.localStorage.getItem(ACTION_PREFERENCES_KEY) || "null");
    return Array.isArray(stored) && stored.every((key) => typeof key === "string")
      ? stored
      : DEFAULT_ACTION_KEYS;
  } catch {
    return DEFAULT_ACTION_KEYS;
  }
};

export interface ITicketWorkflowActionsProps {
  ticket: ITicket;
  availableStatuses: readonly TktStatus[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  assetOptions?: readonly ITicketAssetOption[];
  capabilities?: Readonly<Record<string, boolean>>;
  isExecuting?: boolean;
  initialAction?: TicketActionType;
  onTriage?(selection: ITicketTriageSelection): Promise<void> | void;
  onSubmitTriage?(values: ITriageFormValues, expectedVersion?: string): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onSubmitAssignment?(values: IAssignmentFormValues, expectedVersion?: string): Promise<ITicketAssignmentSubmissionResult | string | void> | ITicketAssignmentSubmissionResult | string | void;
  onChangeStatus?(status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string): Promise<void> | void;
  onResolve?(content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number): Promise<void> | void;
  onUpdateResolutionContent?(content: ITicketResolutionContent, expectedVersion?: string): Promise<void> | void;
  onClose?(closureNote: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onApprove?(note?: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onApproveWaiting?(note?: string, expectedVersion?: string): Promise<void> | void;
  onReject?(reason: string, expectedVersion?: string): Promise<void> | void;
  onRejectWaiting?(reason: string, expectedVersion?: string): Promise<void> | void;
  onReopen?(reason: string, expectedVersion?: string): Promise<void> | void;
  onCancel?(reason: string, expectedVersion?: string): Promise<void> | void;
  onEscalate?(reason: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onWorklog?(input: ITicketWorklogInput, expectedVersion?: string): Promise<string | void> | string | void;
  onCorrectWorklog?(sourceActivityId: number, input: ITicketWorklogInput, reason: string): Promise<string | void> | string | void;
  onRetryWorklogAttachments?(activityId: number, attachments: readonly import("../../contracts/ITicketContracts").IWorklogAttachmentInput[]): Promise<string | void> | string | void;
  onMilestone?(milestone: TicketManualMilestone, expectedVersion?: string): Promise<void> | void;
  onCorrectScope?(values: ITicketScopeCorrectionValues, expectedVersion?: string): Promise<ITicketMutationResult | void> | ITicketMutationResult | void;
  onUpdateMetadata?(values: IUpdateTicketMetadataValues, expectedVersion?: string): Promise<ITicketMutationResult | void> | ITicketMutationResult | void;
  onBack?(): void;
  closureFormGateway?: ITicketWorkflowFormGateway;
  extraActions?: React.ReactNode;
}

export const TicketWorkflowActions: React.FC<ITicketWorkflowActionsProps> = ({
  ticket,
  catalogAdapter,
  routingAdapter,
  triageOptions = [],
  categoryOptions = [],
  assetOptions = [],
  capabilities,
  isExecuting,
  initialAction,
  onTriage,
  onSubmitTriage,
  onAssign,
  onSubmitAssignment,
  onChangeStatus,
  onResolve,
  onUpdateResolutionContent,
  onClose,
  onApprove,
  onApproveWaiting,
  onReject,
  onRejectWaiting,
  onReopen,
  onCancel,
  onEscalate,
  onWorklog,
  onMilestone,
  onCorrectScope,
  onUpdateMetadata,
  onBack,
  closureFormGateway,
  extraActions,
}) => {
  const isMobile = useIsMobile(768);
  const [activeAction, setActiveAction] = React.useState<TicketActionType | undefined>(initialAction);
  const [statusError, setStatusError] = React.useState<string | undefined>();
  const [isRunningStatus, setIsRunningStatus] = React.useState(false);
  const [selectedActionKeys, setSelectedActionKeys] = React.useState<string[]>(loadSelectedActionKeys);
  const [draftActionKeys, setDraftActionKeys] = React.useState<string[]>(selectedActionKeys);
  const [isCustomizationOpen, setIsCustomizationOpen] = React.useState(false);
  const statusSubmissionRef = React.useRef(false);
  const extraActionsRef = React.useRef<HTMLDivElement>(null);
  const [extraActionInfo, setExtraActionInfo] = React.useState<{ hasAction: boolean; label?: string; disabled: boolean }>({
    hasAction: false,
    disabled: false,
  });

  React.useEffect(() => {
    if (initialAction) setActiveAction(initialAction);
  }, [initialAction, ticket.id]);

  React.useEffect(() => {
    if (!extraActionsRef.current) return;
    const check = () => {
      const host = extraActionsRef.current as HTMLDivElement & { querySelector?: (selector: string) => HTMLButtonElement | null };
      const button = host.querySelector?.("button");
      const label = button?.getAttribute("aria-label")?.trim()
        || button?.querySelector("span")?.textContent?.trim()
        || button?.textContent?.trim();
      const nextInfo = button
        ? { hasAction: true, label: label || "Tạo RMA", disabled: button.disabled }
        : { hasAction: false, label: undefined, disabled: false };
      setExtraActionInfo((current) => (
        current.hasAction === nextInfo.hasAction &&
        current.label === nextInfo.label &&
        current.disabled === nextInfo.disabled
          ? current
          : nextInfo
      ));
    };
    check();
    if (typeof MutationObserver !== "undefined") {
      const observer = new MutationObserver(check);
      observer.observe(extraActionsRef.current, { childList: true, subtree: true, attributes: true });
      return () => observer.disconnect();
    }
  }, [extraActions]);

  // A direct consumer that did not receive the canonical capability snapshot
  // must not gain a mutation action merely because it supplied a handler.
  const can = React.useCallback((name: string): boolean => Boolean(capabilities?.[name]), [capabilities]);
  const statusAction = getTicketStatusAction(ticket, capabilities, Boolean(onChangeStatus));
  const pendingPause = ticket.status === "InProgress" &&
    ticket.slaSnapshot?.pauseRequest?.status === "PendingApproval";

  const runStatusAction = React.useCallback(async (action: TicketStatusAction): Promise<void> => {
    if (action === "wait") {
      setStatusError(undefined);
      setActiveAction("status");
      return;
    }
    if (!onChangeStatus || statusSubmissionRef.current) return;
    statusSubmissionRef.current = true;
    setIsRunningStatus(true);
    setStatusError(undefined);
    try {
      await onChangeStatus("InProgress", undefined, undefined, ticket.version);
    } catch (error) {
      setStatusError(toTicketUserMessage(error, "Không thể cập nhật trạng thái phiếu yêu cầu."));
    } finally {
      statusSubmissionRef.current = false;
      setIsRunningStatus(false);
    }
  }, [onChangeStatus, ticket.version]);

  const isOutOfScopeTicket = ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";
  const hasAssignmentAction = Boolean((onAssign || onSubmitAssignment) && can("canAssign"));
  const hasScopeCorrectionAction = Boolean(
    onCorrectScope &&
    can("canCorrectScope") &&
    ticket.status !== "New" &&
    ticket.status !== "Resolved" &&
    ticket.status !== "Closed" &&
    ticket.status !== "Cancelled" &&
    isOutOfScopeTicket,
  );

  const configurableActions = React.useMemo<IConfigurableAction[]>(() => {
    const items: IConfigurableAction[] = [];

    if (statusAction && !pendingPause) {
      items.push({
        key: "status",
        label: isRunningStatus ? "Đang xử lý..." : getTicketStatusActionLabel(statusAction),
        iconName: "Sync",
        invoke: () => void runStatusAction(statusAction),
        disabled: Boolean(isExecuting || isRunningStatus),
        loading: isRunningStatus,
      });
    }

    if (pendingPause &&
      (onApproveWaiting || onRejectWaiting) && (can("canApprovePause") || can("canRejectPause"))) {
      items.push({
        key: "waitApproval",
        label: "Tạm dừng phiếu",
        iconName: "Completed",
        invoke: () => setActiveAction("waitApproval"),
        disabled: Boolean(isExecuting),
      });
    }

    if (hasAssignmentAction) {
      const combinesScopeCorrection = isOutOfScopeTicket && hasScopeCorrectionAction;
      items.push({
        key: "assign",
        label: combinesScopeCorrection
          ? "Cập nhật"
          : ticket.assigneeEmail ? "Cập nhật" : "Phân công và thực hiện",
        iconName: combinesScopeCorrection ? "Edit" : "Contact",
        invoke: () => setActiveAction("assign"),
        disabled: Boolean(isExecuting),
      });
    }

    if (onResolve && can("canResolve")) {
      items.push({ key: "resolve", label: "Hoàn tất xử lý", iconName: "Completed", invoke: () => setActiveAction("resolve"), disabled: Boolean(isExecuting) });
    }

    if (onClose && can("canClose")) {
      items.push({ key: "close", label: "Đóng phiếu yêu cầu", iconName: "Lock", invoke: () => setActiveAction("close"), disabled: Boolean(isExecuting) });
    }

    if (onWorklog && can("canWorklog")) {
      items.push({ key: "worklog", label: "Ghi nhật ký xử lý", iconName: "AddNotes", invoke: () => setActiveAction("worklog"), disabled: Boolean(isExecuting) });
    }

    if (onUpdateResolutionContent && can("canUpdateResolutionContent")) {
      items.push({ key: "resolutionContent", label: "Cập nhật nội dung xử lý", iconName: "EditNote", invoke: () => setActiveAction("resolutionContent"), disabled: Boolean(isExecuting) });
    }

    if (onMilestone && can("canMilestone")) {
      items.push({ key: "milestone", label: "Ghi nhận mốc SLA", iconName: "Clock", invoke: () => setActiveAction("milestone"), disabled: Boolean(isExecuting) });
    }

    if (extraActionInfo.hasAction) {
      items.push({
        key: "extraAction",
        label: extraActionInfo.label || "Tạo RMA",
        iconName: "Repair",
        invoke: () => {
          const host = extraActionsRef.current as HTMLDivElement & { querySelector?: (selector: string) => HTMLButtonElement | null } | null;
          host?.querySelector?.("button")?.click();
        },
        disabled: Boolean(isExecuting || extraActionInfo.disabled),
      });
    }

    if (onUpdateMetadata && (ticket.status === "New" || (ticket.status as string) === "Triage" || ticket.status === "Triaged" || ticket.status === "Assigned")) {
      items.push({ key: "editMetadata", label: "Chỉnh sửa thông tin phiếu", iconName: "Edit", invoke: () => setActiveAction("editMetadata"), disabled: Boolean(isExecuting) });
    }

    if (hasScopeCorrectionAction && !hasAssignmentAction) {
      items.push({ key: "correctScope", label: "Hiệu chỉnh phạm vi", iconName: "Edit", invoke: () => setActiveAction("correctScope"), disabled: Boolean(isExecuting) });
    }

    if ((onTriage || onSubmitTriage) && can("canTriage")) {
      items.push({
        key: "triage",
        label: ticket.status === "New" ? "Phân loại phiếu" : "Điều chỉnh phân loại",
        iconName: "Tag",
        invoke: () => setActiveAction("triage"),
        disabled: Boolean(isExecuting),
      });
    }

    if (onEscalate && can("canEscalate")) {
      items.push({ key: "escalate", label: "Chuyển cấp", iconName: "ChevronUp", invoke: () => setActiveAction("escalate"), disabled: Boolean(isExecuting) });
    }

    if (onApprove && can("canApprove")) {
      items.push({ key: "approve", label: "Phê duyệt đóng phiếu", iconName: "Completed", invoke: () => setActiveAction("approve"), disabled: Boolean(isExecuting) });
    }

    if (onReject && can("canReject")) {
      items.push({ key: "reject", label: "Từ chối phê duyệt", iconName: "Error", invoke: () => setActiveAction("reject"), disabled: Boolean(isExecuting) });
    }

    if (onReopen && can("canReopen")) {
      items.push({ key: "reopen", label: "Mở lại phiếu", iconName: "Undo", invoke: () => setActiveAction("reopen"), disabled: Boolean(isExecuting) });
    }

    if (onCancel && can("canCancel")) {
      items.push({
        key: "cancel",
        label: "Hủy phiếu",
        iconName: "Delete",
        destructive: true,
        invoke: () => setActiveAction("cancel"),
        disabled: Boolean(isExecuting),
      });
    }

    return items;
  }, [
    ticket,
    can,
    isExecuting,
    extraActionInfo,
    onAssign,
    onSubmitAssignment,
    onUpdateResolutionContent,
    onMilestone,
    onUpdateMetadata,
    onCorrectScope,
    onTriage,
    onSubmitTriage,
    onEscalate,
    onClose,
    onApprove,
    onApproveWaiting,
    onReject,
    onRejectWaiting,
    onReopen,
    onCancel,
    onResolve,
    onWorklog,
    hasAssignmentAction,
    hasScopeCorrectionAction,
    isOutOfScopeTicket,
    statusAction,
    pendingPause,
    isRunningStatus,
    runStatusAction,
  ]);

  const selectedActions = React.useMemo(
    () => configurableActions.length <= 3
      ? configurableActions
      : configurableActions.filter((action) => selectedActionKeys.indexOf(action.key) >= 0),
    [configurableActions, selectedActionKeys],
  );

  const toggleDraftAction = React.useCallback((key: string) => {
    setDraftActionKeys((current) => current.indexOf(key) >= 0
      ? current.filter((item) => item !== key)
      : [...current, key]);
  }, []);

  const applyActionPreferences = React.useCallback(() => {
    setSelectedActionKeys(draftActionKeys);
    setIsCustomizationOpen(false);
    try {
      window.localStorage.setItem(ACTION_PREFERENCES_KEY, JSON.stringify(draftActionKeys));
    } catch {
      // Keep the in-memory preference when browser storage is unavailable.
    }
  }, [draftActionKeys]);

  const openCustomization = React.useCallback(() => {
    setDraftActionKeys(selectedActionKeys);
    setIsCustomizationOpen(true);
  }, [selectedActionKeys]);

  const closeCustomization = React.useCallback(() => {
    setDraftActionKeys(selectedActionKeys);
    setIsCustomizationOpen(false);
  }, [selectedActionKeys]);

  const customizationMenuItems = React.useMemo<IContextualMenuItem[]>(() => [
    ...configurableActions.map((action) => ({
      key: action.key,
      text: action.label,
      iconProps: { iconName: action.iconName },
      canCheck: true,
      checked: draftActionKeys.indexOf(action.key) >= 0,
      className: action.destructive ? "destructive-action-item" : undefined,
      onClick: (event?: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>) => {
        event?.preventDefault();
        toggleDraftAction(action.key);
      },
    })),
    { key: "apply-divider", itemType: ContextualMenuItemType.Divider },
    {
      key: "apply-customization",
      text: "Áp dụng",
      className: "apply-action-item",
      onClick: applyActionPreferences,
    },
  ], [applyActionPreferences, configurableActions, draftActionKeys, toggleDraftAction]);

  const moreMenuProps = React.useMemo(() => ({
    items: customizationMenuItems,
    ariaLabel: "Tùy chỉnh thao tác",
    useTargetWidth: true,
    gapSpace: 4,
    directionalHint: DirectionalHint.bottomRightEdge,
    isBeakVisible: false,
    calloutProps: {
      calloutMaxHeight: 340,
      styles: calloutStyles,
    },
    styles: contextualMenuStyles,
    onMenuOpened: () => setDraftActionKeys(selectedActionKeys),
  }), [customizationMenuItems, selectedActionKeys]);

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    ...(onBack ? [{
      id: "tickets:detail:" + ticket.id + ":back",
      label: "Quay lại danh sách",
      iconName: "Back",
      intent: "neutral" as const,
      onInvoke: onBack,
      ariaLabel: "Quay lại danh sách",
    }] : []),
    ...(configurableActions.length > 3 ? [{
      id: "tickets:detail:" + ticket.id + ":customize",
      label: "Tùy chỉnh thao tác",
      iconName: "Settings",
      intent: "neutral" as const,
      onInvoke: openCustomization,
      ariaLabel: "Tùy chỉnh thao tác",
    }] : []),
    ...selectedActions.map((action) => ({
      id: "tickets:detail:" + ticket.id + ":" + action.key,
      label: action.label,
      iconName: action.iconName,
      intent: action.destructive ? "danger" as const : action.key === "status" ? "primary" as const : "neutral" as const,
      disabled: action.disabled,
      loading: action.loading,
      onInvoke: action.invoke,
      ariaLabel: action.label,
    })),
  ], [configurableActions.length, onBack, openCustomization, selectedActions, ticket.id]);
  useRegisterMobileActions("tickets:detail:" + ticket.id, mobileActions);

  const hasVisibleActionButtons = Boolean(
    selectedActions.length > 0 ||
    configurableActions.length > 0
  );

  if (!hasVisibleActionButtons && !statusError && !activeAction && !extraActions) {
    return null;
  }

  return (
    <>
      {(hasVisibleActionButtons || statusError) && (
        <section className={styles.actions} aria-label="Thao tác phiếu yêu cầu">
          {statusError && <InlineAlert type="error" message={statusError} />}
          {hasVisibleActionButtons && (
            <div className={styles.buttonGroup}>
              {!isMobile && selectedActions.map((action) => (
                <ActionButton
                  className={action.destructive ? styles.destructiveAction : undefined}
                  disabled={action.disabled}
                  iconName={action.iconName}
                  key={action.key}
                  label={action.label}
                  loading={action.loading}
                  onClick={action.invoke}
                  variant="full"
                />
              ))}

              {!isMobile && configurableActions.length > 3 && (
                <DefaultButton
                  disabled={isExecuting}
                  iconProps={{ iconName: "Settings" }}
                  text="Tùy chỉnh thao tác"
                  menuProps={moreMenuProps}
                  styles={moreButtonStyles}
                />
              )}
            </div>
          )}
        </section>
      )}

      {extraActions && (
        <div ref={extraActionsRef} className={styles.extensionHost} aria-hidden="true">
          {extraActions}
        </div>
      )}

      <SidePanel
        footer={(
          <div className={styles.customizationFooter}>
            <DefaultButton onClick={closeCustomization} text="Hủy" />
            <PrimaryButton onClick={applyActionPreferences} text="Áp dụng" />
          </div>
        )}
        headerIcon="Settings"
        isOpen={isMobile && isCustomizationOpen}
        onClose={closeCustomization}
        title="Tùy chỉnh thao tác"
        width="narrow"
      >
        <p className={styles.customizationHint}>Chọn các thao tác sẽ hiển thị trong menu dấu ba chấm.</p>
        <div className={styles.customizationOptions}>
          {configurableActions.map((action) => (
            <Checkbox
              checked={draftActionKeys.indexOf(action.key) >= 0}
              key={action.key}
              label={action.label}
              onChange={() => toggleDraftAction(action.key)}
              styles={{ root: { minHeight: 48 }, label: { alignItems: "center" } }}
            />
          ))}
        </div>
      </SidePanel>

      <TicketActionPanel
        assetOptions={assetOptions}
        catalogAdapter={catalogAdapter}
        routingAdapter={routingAdapter}
        capabilities={capabilities}
        categoryOptions={categoryOptions}
        canAssign={can("canAssign")}
        canChangeStatus={can("canWork") || can("canWait")}
        canClose={can("canClose")}
        canApprove={can("canApprove")}
        canReject={can("canReject")}
        canReopen={can("canReopen")}
        canCancel={can("canCancel")}
        canWorklog={can("canWorklog")}
        canMilestone={can("canMilestone")}
        canResolve={can("canResolve")}
        canTriage={can("canTriage")}
        canCorrectScope={can("canCorrectScope")}
        initialAction={activeAction}
        isOpen={Boolean(activeAction)}
        onAssign={onAssign ? (_: number | string, assigneeEmail: string) => onAssign(assigneeEmail) : undefined}
        onClose={() => setActiveAction(undefined)}
        onCloseTicket={onClose ? (_: number | string, closureNote: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number) => onClose(closureNote, content, expectedVersion, formResponseId) : undefined}
        onApprove={onApprove ? (_: number | string, note?: string, expectedVersion?: string, formResponseId?: number) => onApprove(note, expectedVersion, formResponseId) : undefined}
        onApproveWaiting={onApproveWaiting ? (_: number | string, note?: string, expectedVersion?: string) => onApproveWaiting(note, expectedVersion) : undefined}
        onReject={onReject ? (_: number | string, reason: string, expectedVersion?: string) => onReject(reason, expectedVersion) : undefined}
        onRejectWaiting={onRejectWaiting ? (_: number | string, reason: string, expectedVersion?: string) => onRejectWaiting(reason, expectedVersion) : undefined}
        onReopen={onReopen ? (_: number | string, reason: string, expectedVersion?: string) => onReopen(reason, expectedVersion) : undefined}
        onCancel={onCancel ? (_: number | string, reason: string, expectedVersion?: string) => onCancel(reason, expectedVersion) : undefined}
        onEscalate={onEscalate ? (_: number | string, reason: string, expectedVersion?: string, formResponseId?: number) => onEscalate(reason, expectedVersion, formResponseId) : undefined}
        onWorklog={onWorklog ? (_: number | string, input: ITicketWorklogInput, expectedVersion?: string) => onWorklog(input, expectedVersion) : undefined}
        onMilestone={onMilestone ? (_: number | string, milestone: TicketManualMilestone, expectedVersion?: string) => onMilestone(milestone, expectedVersion) : undefined}
        onChangeStatus={onChangeStatus ? (_: number | string, status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string) => onChangeStatus(status, note, waitingReason, expectedVersion) : undefined}
        onResolve={onResolve ? (_: number | string, content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number) => onResolve(content, expectedVersion, closureFormResponseId) : undefined}
        onUpdateResolutionContent={onUpdateResolutionContent ? (_: number | string, content: ITicketResolutionContent, expectedVersion?: string) => onUpdateResolutionContent(content, expectedVersion) : undefined}
        closureFormGateway={closureFormGateway}
        onTriage={onTriage ? (_: number | string, selection: ITicketTriageSelection) => onTriage(selection) : undefined}
        onSubmitTriage={onSubmitTriage ? (_: number | string, values: ITriageFormValues, expectedVersion?: string) => onSubmitTriage(values, expectedVersion) : undefined}
        onSubmitAssignment={onSubmitAssignment ? (_: number | string, values: IAssignmentFormValues, expectedVersion?: string) => onSubmitAssignment(values, expectedVersion) : undefined}
        onCorrectScope={onCorrectScope ? (_: number | string, values: ITicketScopeCorrectionValues, expectedVersion?: string) => onCorrectScope(values, expectedVersion) : undefined}
        onUpdateMetadata={onUpdateMetadata ? (_: number | string, values: IUpdateTicketMetadataValues, expectedVersion?: string) => onUpdateMetadata(values, expectedVersion) : undefined}
        ticket={ticket}
        triageOptions={triageOptions}
      />
    </>
);
};
