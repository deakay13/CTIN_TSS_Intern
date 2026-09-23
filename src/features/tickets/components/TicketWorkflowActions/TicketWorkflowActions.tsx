import * as React from "react";
import { DefaultButton, type IButtonStyles } from "@fluentui/react/lib/Button";
import {
  ContextualMenuItemType,
  DirectionalHint,
  type IContextualMenuItem,
  type IContextualMenuStyles,
} from "@fluentui/react/lib/ContextualMenu";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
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
import { TicketActionPanel, type ITicketAssignmentSubmissionResult, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import { getTicketStatusAction, getTicketStatusActionLabel, type TicketStatusAction } from "../TicketActionPanel/TicketStatusAction";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketWorkflowActions.module.scss";

const contextualMenuStyles: Partial<IContextualMenuStyles> = {
  container: {
    borderRadius: 8,
    border: "none",
    backgroundColor: "#ffffff",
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
  onTriage?(selection: ITicketTriageSelection): Promise<void> | void;
  onSubmitTriage?(values: ITriageFormValues, expectedVersion?: string): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onSubmitAssignment?(values: IAssignmentFormValues, expectedVersion?: string): Promise<ITicketAssignmentSubmissionResult | string | void> | ITicketAssignmentSubmissionResult | string | void;
  onChangeStatus?(status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string): Promise<void> | void;
  onResolve?(content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number): Promise<void> | void;
  onUpdateResolutionContent?(content: ITicketResolutionContent, expectedVersion?: string): Promise<void> | void;
  onClose?(closureNote: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onApprove?(note?: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onReject?(reason: string, expectedVersion?: string): Promise<void> | void;
  onReopen?(reason: string, expectedVersion?: string): Promise<void> | void;
  onCancel?(reason: string, expectedVersion?: string): Promise<void> | void;
  onEscalate?(reason: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onWorklog?(input: ITicketWorklogInput, expectedVersion?: string): Promise<string | void> | string | void;
  onCorrectWorklog?(sourceActivityId: number, input: ITicketWorklogInput, reason: string): Promise<string | void> | string | void;
  onRetryWorklogAttachments?(activityId: number, attachments: readonly import("../../contracts/ITicketContracts").IWorklogAttachmentInput[]): Promise<string | void> | string | void;
  onMilestone?(milestone: TicketManualMilestone, expectedVersion?: string): Promise<void> | void;
  onCorrectScope?(values: ITicketScopeCorrectionValues, expectedVersion?: string): Promise<void> | void;
  onUpdateMetadata?(values: IUpdateTicketMetadataValues, expectedVersion?: string): Promise<void> | void;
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
  onTriage,
  onSubmitTriage,
  onAssign,
  onSubmitAssignment,
  onChangeStatus,
  onResolve,
  onUpdateResolutionContent,
  onClose,
  onApprove,
  onReject,
  onReopen,
  onCancel,
  onEscalate,
  onWorklog,
  onMilestone,
  onCorrectScope,
  onUpdateMetadata,
  closureFormGateway,
  extraActions,
}) => {
  const isMobile = useIsMobile(768);
  const [activeAction, setActiveAction] = React.useState<TicketActionType | undefined>();
  const [statusError, setStatusError] = React.useState<string | undefined>();
  const [isRunningStatus, setIsRunningStatus] = React.useState(false);
  const statusSubmissionRef = React.useRef(false);
  const extraActionsRef = React.useRef<HTMLDivElement>(null);
  const [extraActionInfo, setExtraActionInfo] = React.useState<{ hasAction: boolean; label?: string; disabled: boolean }>({
    hasAction: false,
    disabled: false,
  });

  React.useEffect(() => {
    if (!extraActionsRef.current) return;
    const check = () => {
      const host = extraActionsRef.current as HTMLDivElement & { querySelector?: (selector: string) => HTMLButtonElement | null };
      const button = host.querySelector?.("button");
      const nextInfo = button
        ? { hasAction: true, label: button.textContent?.trim() || "Tạo RMA", disabled: button.disabled }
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

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "tickets:detail:" + ticket.id + ":worklog",
      label: "Ghi nhật ký xử lý",
      iconName: "AddNotes",
      intent: "primary",
      visible: Boolean(onWorklog && can("canWorklog")),
      disabled: Boolean(isExecuting),
      onInvoke: () => setActiveAction("worklog"),
      ariaLabel: "Mở form ghi nhật ký xử lý",
    },
  ], [capabilities, isExecuting, onWorklog, ticket.id]);
  useRegisterMobileActions("tickets:detail:" + ticket.id, mobileActions);

  const runStatusAction = async (action: TicketStatusAction): Promise<void> => {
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
  };

  const moreMenuItems = React.useMemo<IContextualMenuItem[]>(() => {
    const items: IContextualMenuItem[] = [];

    if ((onAssign || onSubmitAssignment) && can("canAssign")) {
      items.push({
        key: "assign",
        text: ticket.assigneeEmail ? "Cập nhật phân bổ" : "Phân công và thực hiện",
        iconProps: { iconName: "Contact", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("assign"),
        disabled: isExecuting,
      });
    }

    if (onUpdateResolutionContent && can("canUpdateResolutionContent")) {
      items.push({
        key: "resolutionContent",
        text: "Cập nhật nội dung xử lý",
        iconProps: { iconName: "EditNote", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("resolutionContent"),
        disabled: isExecuting,
      });
    }

    if (onMilestone && can("canMilestone")) {
      items.push({
        key: "milestone",
        text: "Ghi nhận mốc SLA",
        iconProps: { iconName: "Clock", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("milestone"),
        disabled: isExecuting,
      });
    }

    if (extraActionInfo.hasAction) {
      items.push({
        key: "extraAction",
        text: extraActionInfo.label || "Tạo RMA",
        iconProps: { iconName: "Repair", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => {
          const host = extraActionsRef.current as HTMLDivElement & { querySelector?: (selector: string) => HTMLButtonElement | null } | null;
          host?.querySelector?.("button")?.click();
        },
        disabled: isExecuting || extraActionInfo.disabled,
      });
    }

    if (onUpdateMetadata && (ticket.status === "New" || (ticket.status as string) === "Triage" || ticket.status === "Triaged" || ticket.status === "Assigned")) {
      items.push({
        key: "editMetadata",
        text: "Chỉnh sửa thông tin phiếu",
        iconProps: { iconName: "Edit", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("editMetadata"),
        disabled: isExecuting,
      });
    }

    if (onCorrectScope && can("canCorrectScope") && ticket.status !== "New" && (ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope")) {
      items.push({
        key: "correctScope",
        text: "Hiệu chỉnh phạm vi",
        iconProps: { iconName: "Edit", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("correctScope"),
        disabled: isExecuting,
      });
    }

    if ((onTriage || onSubmitTriage) && can("canTriage")) {
      items.push({
        key: "triage",
        text: ticket.status === "New" ? "Phân loại phiếu" : "Điều chỉnh phân loại",
        iconProps: { iconName: "Tag", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("triage"),
        disabled: isExecuting,
      });
    }

    if (onEscalate && can("canEscalate")) {
      items.push({
        key: "escalate",
        text: "Chuyển cấp",
        iconProps: { iconName: "ChevronUp", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("escalate"),
        disabled: isExecuting,
      });
    }

    if (onClose && can("canClose")) {
      items.push({
        key: "close",
        text: "Đóng phiếu",
        iconProps: { iconName: "Lock", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("close"),
        disabled: isExecuting,
      });
    }

    if (onApprove && can("canApprove")) {
      items.push({
        key: "approve",
        text: "Phê duyệt đóng phiếu",
        iconProps: { iconName: "Completed", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("approve"),
        disabled: isExecuting,
      });
    }

    if (onReject && can("canReject")) {
      items.push({
        key: "reject",
        text: "Từ chối phê duyệt",
        iconProps: { iconName: "Error", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("reject"),
        disabled: isExecuting,
      });
    }

    if (onReopen && can("canReopen")) {
      items.push({
        key: "reopen",
        text: "Mở lại phiếu",
        iconProps: { iconName: "Revise", styles: { root: { color: "#64748b", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("reopen"),
        disabled: isExecuting,
      });
    }

    if (onCancel && can("canCancel")) {
      if (items.length > 0) {
        items.push({
          key: "cancel-divider",
          itemType: ContextualMenuItemType.Divider,
        });
      }
      items.push({
        key: "cancel",
        text: "Hủy phiếu",
        className: "destructive-action-item",
        iconProps: { iconName: "Delete", styles: { root: { color: "#dc2626", fontSize: 14, marginRight: 8 } } },
        onClick: () => setActiveAction("cancel"),
        disabled: isExecuting,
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
    onReject,
    onReopen,
    onCancel,
  ]);

  const moreMenuProps = React.useMemo(() => ({
    items: moreMenuItems,
    gapSpace: 4,
    directionalHint: DirectionalHint.bottomRightEdge,
    isBeakVisible: false,
    calloutProps: {
      calloutMaxHeight: 340,
      styles: calloutStyles,
    },
    styles: contextualMenuStyles,
  }), [moreMenuItems]);

  const hasVisibleActionButtons = Boolean(
    statusAction ||
    (onResolve && can("canResolve")) ||
    (onWorklog && can("canWorklog") && !isMobile) ||
    moreMenuItems.length > 0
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
              {/* Primary Action 1: Status Action */}
              {statusAction && (
                <ActionButton
                  disabled={isExecuting || isRunningStatus}
                  iconName="Sync"
                  label={isRunningStatus ? "Đang xử lý..." : getTicketStatusActionLabel(statusAction)}
                  loading={isRunningStatus}
                  onClick={() => void runStatusAction(statusAction)}
                  variant="full"
                />
              )}

              {/* Primary Action 2: Resolve Action */}
              {onResolve && can("canResolve") && (
                <ActionButton
                  disabled={isExecuting}
                  iconName="Completed"
                  label="Hoàn tất xử lý"
                  onClick={() => setActiveAction("resolve")}
                  variant="full"
                />
              )}

              {/* Primary Action 3: Worklog Action */}
              {onWorklog && can("canWorklog") && !isMobile && (
                <ActionButton
                  disabled={isExecuting}
                  iconName="AddNotes"
                  label="Ghi nhật ký xử lý"
                  onClick={() => setActiveAction("worklog")}
                  variant="full"
                />
              )}

              {/* Secondary actions dropdown button */}
              {moreMenuItems.length > 0 && (
                <DefaultButton
                  disabled={isExecuting}
                  iconProps={{ iconName: "Add" }}
                  text="Thêm thao tác"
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
        onReject={onReject ? (_: number | string, reason: string, expectedVersion?: string) => onReject(reason, expectedVersion) : undefined}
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
