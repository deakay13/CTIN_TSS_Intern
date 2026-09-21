import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { ActionButton } from "@core/ui/buttons";

import type { ITicketEvent } from "../../models/ITicketEvent";
import type { ITicketStoredFormResponse, TicketDynamicFormValue } from "../../contracts/ITicketDependencyGateways";
import type { ITicketWorklogInput, IWorklogAttachmentInput, IWorklogLink } from "../../contracts/ITicketContracts";
import { TicketWorklogCorrectionForm } from "./TicketWorklogCorrectionForm";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketTimeline.module.scss";
import {
  TICKET_ATTACHMENT_ACCEPT,
  validateTicketAttachment,
} from "../../services/policies/TicketAttachmentPolicy";

const EVENT_LABELS: Readonly<Record<string, string>> = {
  Created: "Đã khởi tạo",
  Triaged: "Đã phân loại",
  Assigned: "Đã phân công",
  StatusChanged: "Đã đổi trạng thái",
  Escalated: "Đã chuyển cấp",
  Resolved: "Đã hoàn tất xử lý",
  Closed: "Đã đóng phiếu",
  Cancelled: "Đã hủy phiếu",
};

const isAssignAndStartEvent = (event: ITicketEvent): boolean => {
  if (event.activityType !== "Assign") return false;
  const newValue = event.changes.newValue;
  return Boolean(newValue && typeof newValue === "object" && !Array.isArray(newValue)
    && (newValue as { operationType?: unknown }).operationType === "AssignAndStart");
};

const isReassignmentEvent = (event: ITicketEvent): boolean => {
  if (event.activityType !== "Assign") return false;
  const previousValue = event.changes.previousValue;
  return Boolean(previousValue && typeof previousValue === "object" && !Array.isArray(previousValue)
    && (previousValue as { status?: unknown }).status === "InProgress");
};

const eventLabel = (event: ITicketEvent): string => {
  if (event.activityType === "Worklog") return "Nhật ký xử lý";
  if (event.activityType === "WorklogCorrection") return "Correction Worklog";
  if (event.activityType === "Communication") return "Trao đổi email";
  if (event.activityType === "MetadataUpdated") return "Chỉnh sửa thông tin phiếu";
  if (event.type === "Assigned" && isReassignmentEvent(event)) return "Đã cập nhật phân bổ";
  if (event.type === "Assigned" && isAssignAndStartEvent(event)) return "Đã phân công và thực hiện";
  const content = event.changes.content;
  if (event.type === "StatusChanged" && typeof content === "string" && /^Created by\s+/i.test(content)) {
    return EVENT_LABELS.Created;
  }
  return EVENT_LABELS[event.type] || event.type;
};

const CHANGE_LABELS: Readonly<Record<string, string>> = {
  content: "Nội dung",
  durationMinutes: "Thời lượng (phút)",
};

const normalizeRmaActivityContent = (value: string): string => {
  const duplicateStatus = value.match(/^(\[RMA\]\s+.+\s+-\s+)([A-Za-z][A-Za-z0-9]*)\s+-\s+([A-Za-z][A-Za-z0-9]*)\s*$/);
  return duplicateStatus && duplicateStatus[2].toLocaleLowerCase() === duplicateStatus[3].toLocaleLowerCase()
    ? `${duplicateStatus[1]}${duplicateStatus[2]}`
    : value;
};

const localizeActivityContent = (value: string): string => normalizeRmaActivityContent(value)
  .replace(/^Created by\s+/i, "Đã tạo bởi ")
  .replace(/^Assigned? by\s+/i, "Đã phân công bởi ")
  .replace(/^Status(?: changed)? by\s+/i, "Đã đổi trạng thái bởi ")
  .replace(/^Triaged\s*:\s*/i, "Đã phân loại: ")
  .replace(/\bSeverity\s+/gi, "Mức độ ")
  .replace(/\bType\s+/gi, "Loại phiếu ");

const formatChangeValue = (key: string, value: string | number | boolean): string =>
  key === "content" && typeof value === "string" ? localizeActivityContent(value) : String(value);

const isRmaRoute = (route: string): boolean => {
  const queryIndex = route.indexOf("?");
  const path = route.slice(0, queryIndex >= 0 ? queryIndex : undefined)
    .replace(/^#/, "")
    .replace(/^\/+/, "")
    .split("/")
    .filter(Boolean)
    .pop();
  if (path?.toLocaleLowerCase() !== "assets") return false;

  const query = queryIndex >= 0 ? route.slice(queryIndex + 1) : "";
  return new URLSearchParams(query).get("section")?.trim().toLocaleLowerCase() === "rma";
};

const isInternalRmaLink = (url: string): boolean => {
  const rawUrl = url.trim();
  if (!rawUrl) return false;

  const candidates = [rawUrl];
  try {
    const decodedUrl = decodeURIComponent(rawUrl);
    if (decodedUrl !== rawUrl) candidates.push(decodedUrl);
  } catch (_error) {
    // Keep the original URL when a malformed escape sequence is supplied.
  }

  return candidates.some((candidate) => {
    try {
      const parsed = new URL(candidate, "https://tkt.invalid");
      return (parsed.hash.length > 0 && isRmaRoute(parsed.hash.slice(1)))
        || isRmaRoute(`${parsed.pathname}${parsed.search}`);
    } catch (_error) {
      return isRmaRoute(candidate);
    }
  });
};

export interface ITicketTimelineProps {
  events: readonly ITicketEvent[];
  formResponseId?: number;
  formResponse?: ITicketStoredFormResponse;
  formResponseError?: string;
  onRetryFormResponse?(): void;
  canCorrectWorklog?: boolean;
  onCorrectWorklog?(sourceActivityId: number, input: ITicketWorklogInput, reason: string): Promise<string | void> | string | void;
  onRetryWorklogAttachments?(activityId: number, attachments: readonly IWorklogAttachmentInput[]): Promise<string | void> | string | void;
}

interface IEventDetailValue {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

const eventDetailValues = (event: ITicketEvent): readonly IEventDetailValue[] => Object.entries(event.changes)
    .filter(([key]) => !["activityType", "links", "attachments", "persistenceState", "correctionOfActivityId", "correctionReason", "previousValue", "newValue"].includes(key))
    .filter(([, value]) => typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    .slice(0, 3)
    .map(([key, value]) => ({
      key,
      label: CHANGE_LABELS[key] || key,
      value: formatChangeValue(key, value as string | number | boolean),
    }));

const internalRmaLinkIndex = (event: ITicketEvent): number =>
  event.links?.findIndex((link) => isInternalRmaLink(link.url)) ?? -1;

const mappedRmaLink = (event: ITicketEvent): IWorklogLink | undefined => {
  const index = internalRmaLinkIndex(event);

  if (index < 0 || !Object.prototype.hasOwnProperty.call(event.changes, "content")) return undefined;
  return event.links?.[index];
};

const renderEventDetail = (event: ITicketEvent): React.ReactNode => {
  const rmaLink = mappedRmaLink(event);
  const values = eventDetailValues(event);
  const detailValues = values.length
    ? values.map((item) => item.key === "content" && !item.value.trim() && rmaLink
      ? { ...item, value: rmaLink.label || "Mở hồ sơ RMA" }
      : item)
    : rmaLink
      ? [{ key: "content", label: CHANGE_LABELS.content, value: rmaLink.label || "Mở hồ sơ RMA" }]
      : values;
  if (!detailValues.length) return undefined;

  if (!rmaLink) {
    return detailValues.map((item) => `${item.label}: ${item.value}`).join(" · ");
  }

  return detailValues.map((item, index) => (
    <React.Fragment key={`${item.key}-${index}`}>
      {index > 0 && " · "}
      {item.label}: {item.key === "content" && rmaLink ? (
        <a
          aria-label={`Mở hồ sơ RMA ${rmaLink.label || ""}`.trim()}
          className={styles.activityContentLink}
          href={rmaLink.url}
          rel="noreferrer"
          title={`Mở hồ sơ RMA ${rmaLink.label || ""}`.trim()}
        >
          {item.value}
        </a>
      ) : item.value}
    </React.Fragment>
  ));
};

const standaloneActivityLinks = (event: ITicketEvent): readonly IWorklogLink[] => {
  const mappedIndex = internalRmaLinkIndex(event);
  const hasMappedContent = Boolean(mappedRmaLink(event));
  return (event.links || []).filter((_, index) => !hasMappedContent || index !== mappedIndex);
};

const pendingActivityMessage = (event: ITicketEvent): string | undefined => {
  if (event.persistenceState !== "Pending") return undefined;
  if (event.activityType === "Worklog" || event.activityType === "WorklogCorrection") {
    return "Attachment đang chờ hoàn tất.";
  }
  if (event.activityType === "Assign" || event.type === "Assigned") {
    return isReassignmentEvent(event)
      ? "Cập nhật phân bổ đang chờ đồng bộ người tham gia. SLA hoặc trạng thái phiếu cũng chưa hoàn tất đồng bộ."
      : isAssignAndStartEvent(event)
      ? "Phân công và thực hiện đang chờ đồng bộ người tham gia. SLA hoặc trạng thái phiếu cũng chưa hoàn tất đồng bộ."
      : "Phân công đang chờ đồng bộ người tham gia. SLA hoặc trạng thái phiếu cũng chưa hoàn tất đồng bộ.";
  }
  return "Hoạt động đang chờ hoàn tất đồng bộ.";
};

const getEventVisualMeta = (event: ITicketEvent): { icon: string; tone: string } => {
  if (event.activityType === "Worklog" || event.activityType === "WorklogCorrection") {
    return { icon: "Edit", tone: "warning" };
  }
  if (event.activityType === "Communication") {
    return { icon: "Mail", tone: "info" };
  }
  if (event.activityType === "MetadataUpdated") {
    return { icon: "Edit", tone: "info" };
  }
  if (event.type === "Assigned" || event.activityType === "Assign") {
    return { icon: "UserFollowed", tone: "success" };
  }
  if (event.type === "Created") {
    return { icon: "Add", tone: "primary" };
  }
  if (event.type === "StatusChanged") {
    const content = event.changes.content;
    if (typeof content === "string" && /^Created by\s+/i.test(content)) {
      return { icon: "Add", tone: "primary" };
    }
    return { icon: "Sync", tone: "purple" };
  }
  if (event.type === "Triaged") {
    return { icon: "Tag", tone: "purple" };
  }
  if (event.type === "Resolved") {
    return { icon: "CheckMark", tone: "success" };
  }
  if (event.type === "Closed") {
    return { icon: "Lock", tone: "closed" };
  }
  if (event.type === "Cancelled") {
    return { icon: "Cancel", tone: "danger" };
  }
  if (event.type === "Escalated") {
    return { icon: "Warning", tone: "warning" };
  }
  return { icon: "CircleFill", tone: "neutral" };
};

const DEFAULT_VISIBLE_EVENTS = 5;

export const TicketTimeline: React.FC<ITicketTimelineProps> = ({
  events,
  formResponseId,
  formResponse,
  formResponseError,
  onRetryFormResponse,
  canCorrectWorklog = false,
  onCorrectWorklog,
  onRetryWorklogAttachments,
}) => {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const displayedEvents = isExpanded || events.length <= DEFAULT_VISIBLE_EVENTS
    ? events
    : events.slice(0, DEFAULT_VISIBLE_EVENTS);
  const remainingCount = events.length - DEFAULT_VISIBLE_EVENTS;

  return (
    <>
    <section className={styles.section} aria-labelledby="ticket-activity-title">
      <header>
        <div>
          <span className={styles.eyebrow}>
            <Icon aria-hidden="true" iconName="History" />
            LỊCH SỬ HOẠT ĐỘNG
          </span>
          <h2 id="ticket-activity-title">Hoạt động phiếu yêu cầu</h2>
        </div>
        <span className={styles.counterBadge}>{events.length} hoạt động</span>
      </header>
      {events.length === 0 ? (
        <p className={styles.empty}>Chưa có hoạt động được ghi nhận.</p>
      ) : (
        <>
          <ol className={styles.timeline}>
            {displayedEvents.map((event, index) => {
              const visualMeta = getEventVisualMeta(event);
              const detail = renderEventDetail(event);
              const pendingMsg = pendingActivityMessage(event);
              const links = standaloneActivityLinks(event);
              return (
                <li key={`${event.ticketId}-${event.id || event.type}-${event.occurredAt.toISOString()}-${index}`}>
                  <span className={styles.dot} data-tone={visualMeta.tone}>
                    <Icon aria-hidden="true" iconName={visualMeta.icon} />
                  </span>
                  <div className={styles.timelineItemCard}>
                    <div className={styles.itemHeader}>
                      <div className={styles.itemTitleRow}>
                        <strong>{eventLabel(event)}</strong>
                        <span className={styles.actor}>
                          <Icon aria-hidden="true" iconName="Contact" />
                          {event.actor.displayName}
                        </span>
                      </div>
                      <time dateTime={event.occurredAt.toISOString()}>{event.occurredAt.toLocaleString("vi-VN")}</time>
                    </div>
                    {detail && <p className={styles.itemDetail}>{detail}</p>}
                    {pendingMsg && <p className={styles.pendingMessage} role="status">{pendingMsg}</p>}
                    {event.correctionOfActivityId && <p className={styles.correctionNotice}>Correction của Worklog #{event.correctionOfActivityId}</p>}
                    {links.length > 0 && <ul aria-label="Liên kết của hoạt động" className={styles.activityLinks}>{links.map((link, linkIndex) => {
                      const label = link.label || link.url;
                      return <li key={`${link.url}-${linkIndex}`}><a
                        className={styles.activityLink}
                        href={link.url}
                        rel="noreferrer"
                        title={label}
                        {...(isInternalRmaLink(link.url) ? {} : { target: "_blank" })}
                      >
                        <Icon aria-hidden="true" iconName="Link" />
                        {label}
                      </a></li>;
                    })}</ul>}
                    {event.attachments && event.attachments.length > 0 && <ul aria-label="Tệp của hoạt động" className={styles.attachmentList}>{event.attachments.map((attachment) => <li key={attachment.uniqueId || attachment.serverRelativeUrl}><a href={attachment.absoluteUrl} rel="noreferrer" target="_blank" className={styles.attachmentLink}><Icon aria-hidden="true" iconName="Attach" />{attachment.fileName}</a></li>)}</ul>}
                    {event.id && (canCorrectWorklog || onRetryWorklogAttachments) && (event.activityType === "Worklog" || event.activityType === "WorklogCorrection") && <TimelineWorklogActions event={event} onCorrectWorklog={canCorrectWorklog ? onCorrectWorklog : undefined} onRetryWorklogAttachments={onRetryWorklogAttachments} />}
                  </div>
                </li>
              );
            })}
          </ol>
          {events.length > DEFAULT_VISIBLE_EVENTS && (
            <div className={styles.timelineFooter}>
              <button
                type="button"
                className={styles.toggleExpandButton}
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-expanded={isExpanded}
              >
                <Icon aria-hidden="true" iconName={isExpanded ? "ChevronUp" : "ChevronDown"} />
                <span>
                  {isExpanded
                    ? "Thu gọn bớt hoạt động"
                    : `Xem thêm ${remainingCount} hoạt động cũ hơn (${DEFAULT_VISIBLE_EVENTS}/${events.length})`}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
    {formResponseId && (
      <section className={styles.section} aria-labelledby="ticket-form-response-title">
        <header>
          <div>
            <span className={styles.eyebrow}>
              <Icon aria-hidden="true" iconName="Survey" />
              PHẢN HỒI BIỂU MẪU
            </span>
            <h2 id="ticket-form-response-title">Biểu mẫu lịch sử</h2>
          </div>
          <span className={styles.counterBadge}>Phản hồi #{formResponseId}</span>
        </header>
        {formResponseError ? (
          <div className={styles.responseError} role="alert">
            <span>{formResponseError}</span>
            {onRetryFormResponse && <ActionButton iconName="Sync" label="Thử lại" onClick={onRetryFormResponse} size="small" variant="ghost" />}
          </div>
        ) : !formResponse ? (
          <p className={styles.empty}>Không tìm thấy bản lưu biểu mẫu đã liên kết.</p>
        ) : (
          <div className={styles.responseSnapshot}>
            <div className={styles.responseMeta}>
              <div className={styles.responseTemplateBadge}>
                <Icon aria-hidden="true" iconName="DocumentApproval" className={styles.responseTemplateIcon} />
                <span className={styles.responseTemplateCode}>{formResponse.templateCode}</span>
                <span className={styles.responseVersionTag}>bản phát hành {formResponse.version}</span>
              </div>
              {formResponse.submittedAt && (
                <div className={styles.responseSubmittedTime}>
                  <Icon aria-hidden="true" iconName="Clock" />
                  <time dateTime={formResponse.submittedAt}>{new Date(formResponse.submittedAt).toLocaleString("vi-VN")}</time>
                </div>
              )}
            </div>
            {formResponse.responseSummary && (
              <div className={styles.responseSummaryCallout}>
                <Icon aria-hidden="true" iconName="Info" className={styles.responseSummaryIcon} />
                <p>{formResponse.responseSummary}</p>
              </div>
            )}
            <dl className={styles.responseFields}>
              {(formResponse.fields || []).map((field) => (
                <div key={field.fieldCode} className={styles.responseFieldCard}>
                  <dt>
                    <Icon aria-hidden="true" iconName="TextField" className={styles.responseFieldIcon} />
                    <span>{field.label}</span>
                  </dt>
                  <dd>{formatFormValue(formResponse.answers?.[field.fieldCode])}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
    </section>
    )}
    </>
  );
};

const TimelineWorklogActions: React.FC<{
  event: ITicketEvent;
  onCorrectWorklog?: (sourceActivityId: number, input: ITicketWorklogInput, reason: string) => Promise<string | void> | string | void;
  onRetryWorklogAttachments?: (activityId: number, attachments: readonly IWorklogAttachmentInput[]) => Promise<string | void> | string | void;
}> = ({ event, onCorrectWorklog, onRetryWorklogAttachments }) => {
  const [isEditing, setIsEditing] = React.useState(false);
  const [isRetrying, setIsRetrying] = React.useState(false);
  const [actionError, setActionError] = React.useState<string>();
  const [actionNotice, setActionNotice] = React.useState<string>();
  const content = typeof event.changes.content === "string" ? event.changes.content : "";
  const duration = typeof event.changes.durationMinutes === "number" ? event.changes.durationMinutes : 0;
  if (isEditing && onCorrectWorklog) {
    return <TicketWorklogCorrectionForm
      initialContent={content}
      initialDurationMinutes={duration}
      initialLinks={event.links}
      onCancel={() => setIsEditing(false)}
      onSubmit={async (input, reason) => {
        const warning = await onCorrectWorklog(event.id as number, input, reason);
        setActionNotice(warning || "Đã lưu correction Worklog.");
        setIsEditing(false);
        return warning;
      }}
    />;
  }
  return <div className={styles.worklogActions}>
    {onCorrectWorklog && <ActionButton iconName="Edit" label="Correction" onClick={() => setIsEditing(true)} size="small" variant="ghost" />}
    {event.persistenceState === "Pending" && onRetryWorklogAttachments && <>
      <input
        accept={TICKET_ATTACHMENT_ACCEPT}
        aria-label="Chọn lại attachment Worklog"
        disabled={isRetrying}
        multiple
        onChange={async (inputEvent) => {
          const selectedFiles = Array.from(inputEvent.target.files || []);
          const files = selectedFiles
            .filter((file) => !validateTicketAttachment({
              name: file.name,
              file,
              size: file.size,
              contentType: file.type,
            }))
            .map((file) => ({ name: file.name, file, size: file.size, contentType: file.type }));
          inputEvent.currentTarget.value = "";
          setActionError(undefined);
          setActionNotice(undefined);
          if (!files.length) {
            setActionError("Không có tệp hợp lệ để tải lại. Kích thước tối đa là 10 MB.");
            return;
          }
          if (files.length !== selectedFiles.length) {
            setActionNotice(`${selectedFiles.length - files.length} tệp không hợp lệ đã được bỏ qua.`);
          }
          setIsRetrying(true);
          try {
            const warning = await onRetryWorklogAttachments(event.id as number, files);
            setActionNotice(warning || "Đã tải lại attachment Worklog.");
          } catch (error) {
            setActionError(toTicketUserMessage(error, "Không thể tải lại attachment Worklog."));
          } finally {
            setIsRetrying(false);
          }
        }}
        type="file"
      />
      {isRetrying && <span role="status">Đang tải lại attachment...</span>}
    </>}
    {actionNotice && <p className={styles.worklogNotice} role="status">{actionNotice}</p>}
    {actionError && <p className={styles.worklogError} role="alert">{actionError}</p>}
  </div>;
};

function formatFormValue(value: TicketDynamicFormValue | undefined): string {
  if (Array.isArray(value)) return value.join(", ");
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  return String(value);
}
