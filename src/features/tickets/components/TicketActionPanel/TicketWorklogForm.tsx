import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import type { ITicketWorklogInput, IWorklogLink, IWorklogAttachmentInput } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketActionPanel.module.scss";
import {
  TICKET_ATTACHMENT_ACCEPT,
  validateTicketAttachment,
} from "../../services/policies/TicketAttachmentPolicy";

export interface ITicketWorklogFormProps {
  ticket: ITicket;
  onBack(): void;
  onSubmit(ticketId: number, input: ITicketWorklogInput, expectedVersion?: string): Promise<string | void> | string | void;
  onSuccess(message: string): void;
  onWarning(message: string): void;
  onError(message: string): void;
}

const DURATION_PRESETS = [
  { value: 15, label: "15p" },
  { value: 30, label: "30p" },
  { value: 45, label: "45p" },
  { value: 60, label: "1 giờ" },
  { value: 120, label: "2 giờ" },
  { value: 240, label: "4 giờ" },
] as const;

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

interface IFileTypeMeta {
  iconName: string;
  typeClass: string;
}

function getFileTypeMeta(fileName: string): IFileTypeMeta {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) {
    return { iconName: "FileImage", typeClass: styles.fileTypeImage };
  }
  if (ext === "pdf") {
    return { iconName: "PDF", typeClass: styles.fileTypePdf };
  }
  if (["doc", "docx"].includes(ext)) {
    return { iconName: "WordDocument", typeClass: styles.fileTypeWord };
  }
  if (["xls", "xlsx", "csv"].includes(ext)) {
    return { iconName: "ExcelDocument", typeClass: styles.fileTypeExcel };
  }
  if (["zip", "7z", "rar", "tar", "gz"].includes(ext)) {
    return { iconName: "ZipFolder", typeClass: styles.fileTypeZip };
  }
  return { iconName: "Page", typeClass: styles.fileTypeDefault };
}

export const TicketWorklogForm: React.FC<ITicketWorklogFormProps> = ({
  ticket,
  onBack,
  onSubmit,
  onSuccess,
  onWarning,
  onError,
}) => {
  const [content, setContent] = React.useState("");
  const [duration, setDuration] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkLabel, setLinkLabel] = React.useState("");
  const [links, setLinks] = React.useState<readonly IWorklogLink[]>([]);
  const [attachments, setAttachments] = React.useState<readonly IWorklogAttachmentInput[]>([]);
  const [isAddingLink, setIsAddingLink] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isDragOver, setIsDragOver] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const idempotencyKeyRef = React.useRef(`worklog:${ticket.id}:${Date.now()}`);

  const addLink = (): void => {
    const url = linkUrl.trim();
    if (!isAllowedWorklogUrl(url)) {
      setValidationError("Liên kết Worklog phải bắt đầu bằng http:// hoặc https://.");
      return;
    }
    setLinks((current) => [...current, { url, label: linkLabel.trim() || undefined }]);
    setLinkUrl("");
    setLinkLabel("");
    setIsAddingLink(false);
    setValidationError(undefined);
  };

  const handleFilesAdded = (files: FileList | null): void => {
    if (!files || files.length === 0) return;
    const selectedFiles = Array.from(files);
    const invalid = selectedFiles.filter((file) =>
      Boolean(
        validateTicketAttachment({
          name: file.name,
          file,
          size: file.size,
          contentType: file.type,
        })
      )
    );
    const selected = selectedFiles
      .filter(
        (file) =>
          !validateTicketAttachment({
            name: file.name,
            file,
            size: file.size,
            contentType: file.type,
          })
      )
      .map((file) => ({
        name: file.name,
        file,
        size: file.size,
        contentType: file.type,
      }));

    if (invalid.length > 0) {
      setValidationError(
        `${invalid.length} tệp không hợp lệ (tên, loại hoặc kích thước tối đa 10 MB).`
      );
    } else {
      setValidationError(undefined);
    }
    setAttachments((current) => [...current, ...selected]);
  };

  const handleSubmit = async (): Promise<void> => {
    const durationMinutes = Number(duration);
    if (!content.trim()) {
      setValidationError("Vui lòng nhập nội dung nhật ký xử lý.");
      return;
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) {
      setValidationError("Thời lượng xử lý phải là số phút hợp lệ.");
      return;
    }

    let finalLinks = [...links];
    const trimmedUrl = linkUrl.trim();
    if (trimmedUrl) {
      if (!isAllowedWorklogUrl(trimmedUrl)) {
        setValidationError("Liên kết Worklog phải bắt đầu bằng http:// hoặc https://.");
        return;
      }
      finalLinks = [...finalLinks, { url: trimmedUrl, label: linkLabel.trim() || undefined }];
      setLinkUrl("");
      setLinkLabel("");
    }

    setValidationError(undefined);
    setIsSubmitting(true);
    try {
      const warning = await onSubmit(
        ticket.id,
        {
          content: content.trim(),
          durationMinutes,
          links: finalLinks,
          attachments,
          idempotencyKey: idempotencyKeyRef.current,
        },
        ticket.version
      );
      if (warning) onWarning(`Đã ghi nhận nhật ký xử lý. ${warning}`);
      else onSuccess("Đã ghi nhận nhật ký xử lý.");
    } catch (error) {
      onError(toTicketUserMessage(error, "Không thể ghi nhận nhật ký xử lý."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Ghi nhận nhật ký xử lý</h4>

      {/* Trường 1: Nội dung xử lý */}
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-content">
          Nội dung xử lý <b aria-hidden="true">*</b>
        </label>
        <textarea
          className={styles.textArea}
          disabled={isSubmitting}
          id="ticket-worklog-content"
          onChange={(event) => setContent(event.target.value)}
          placeholder="Nhập công việc đã thực hiện..."
          rows={4}
          value={content}
        />
      </div>

      {/* Trường 2: Thời lượng (Đưa lên ngay sau nội dung xử lý kèm quick chips) */}
      <div className={styles.durationBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-duration">
          Thời lượng xử lý <b aria-hidden="true">*</b>
        </label>
        <div className={styles.durationControlRow}>
          <div className={styles.durationInputWrapper}>
            <input
              className={styles.textInput}
              disabled={isSubmitting}
              id="ticket-worklog-duration"
              min={0}
              onChange={(event) => setDuration(event.target.value)}
              placeholder="Ví dụ: 30"
              type="number"
              value={duration}
            />
            <span className={styles.durationSuffix}>phút</span>
          </div>

          <div className={styles.quickChipsWrapper} role="group" aria-label="Chọn nhanh thời lượng">
            {DURATION_PRESETS.map((preset) => {
              const isSelected = Number(duration) === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  className={`${styles.quickChip} ${isSelected ? styles.quickChipActive : ""}`}
                  disabled={isSubmitting}
                  onClick={() => setDuration(preset.value.toString())}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Trường 3: Khối Đính kèm tệp & Liên kết tham chiếu (Tùy chọn) */}
      <div className={styles.optionalSectionCard}>
        <div className={styles.optionalSectionHeader}>
          <Icon iconName="Attach" />
          <span>Tài liệu đính kèm &amp; Liên kết (Tùy chọn)</span>
        </div>

        {/* Tệp đính kèm */}
        <div className={styles.fieldBlock}>
          <label className={styles.fieldLabel} htmlFor="ticket-worklog-file">
            {attachments.length > 0 ? `Tệp đính kèm (${attachments.length})` : "Tệp đính kèm"}
          </label>

          {attachments.length > 0 && (
            <ul className={styles.attachmentList} aria-label="Tệp Worklog đã chọn">
              {attachments.map((attachment, index) => {
                const meta = getFileTypeMeta(attachment.name);
                return (
                  <li key={`${attachment.name}-${attachment.size || 0}-${index}`} className={styles.attachmentItem}>
                    <div className={styles.attachmentItemMain}>
                      <div className={`${styles.fileIconBadge} ${meta.typeClass}`}>
                        <Icon iconName={meta.iconName} />
                      </div>
                      <div className={styles.attachmentItemDetails}>
                        <span className={styles.attachmentItemName} title={attachment.name}>
                          {attachment.name}
                        </span>
                        <div className={styles.attachmentItemMeta}>
                          <span className={styles.attachmentItemSize}>
                            {formatFileSize(attachment.size || 0)}
                          </span>
                          <span className={styles.attachmentItemStatus}>
                            Sẵn sàng
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.itemRemoveButton}
                      disabled={isSubmitting}
                      title="Xóa tệp"
                      aria-label={`Xóa tệp ${attachment.name}`}
                      onClick={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                    >
                      <Icon iconName="Cancel" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {attachments.length > 0 ? (
            <div
              className={`${styles.dropZoneCompact} ${isDragOver ? styles.dropZoneActive : ""} ${isSubmitting ? styles.dropZoneDisabled : ""}`}
              style={{ marginTop: 8 }}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isSubmitting) setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (!isSubmitting) handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => {
                if (!isSubmitting && fileInputRef.current) fileInputRef.current.click();
              }}
              role="button"
              tabIndex={0}
              aria-label="Kéo thả thêm tệp hoặc bấm để chọn tệp từ máy tính"
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !isSubmitting && fileInputRef.current) {
                  e.preventDefault();
                  fileInputRef.current.click();
                }
              }}
            >
              <input
                accept={TICKET_ATTACHMENT_ACCEPT}
                disabled={isSubmitting}
                id="ticket-worklog-file-more"
                multiple
                ref={fileInputRef}
                style={{ display: "none" }}
                type="file"
                onChange={(event) => {
                  handleFilesAdded(event.target.files);
                  event.currentTarget.value = "";
                }}
              />
              <Icon iconName="CloudUpload" className={styles.dropZoneIcon} />
              <span className={styles.dropZoneText}>
                Kéo thả thêm tệp hoặc <strong>Chọn tệp từ máy tính</strong>
              </span>
            </div>
          ) : (
            <div
              className={`${styles.dropZone} ${isDragOver ? styles.dropZoneActive : ""} ${isSubmitting ? styles.dropZoneDisabled : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isSubmitting) setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (!isSubmitting) handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => {
                if (!isSubmitting && fileInputRef.current) fileInputRef.current.click();
              }}
              role="button"
              tabIndex={0}
              aria-label="Kéo thả hoặc bấm để chọn tệp đính kèm"
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !isSubmitting && fileInputRef.current) {
                  e.preventDefault();
                  fileInputRef.current.click();
                }
              }}
            >
              <input
                accept={TICKET_ATTACHMENT_ACCEPT}
                disabled={isSubmitting}
                id="ticket-worklog-file"
                multiple
                ref={fileInputRef}
                style={{ display: "none" }}
                type="file"
                onChange={(event) => {
                  handleFilesAdded(event.target.files);
                  event.currentTarget.value = "";
                }}
              />
              <Icon iconName="CloudUpload" className={styles.dropZoneIcon} />
              <span className={styles.dropZoneText}>
                Kéo thả tệp vào đây hoặc <strong>Chọn tệp từ máy tính</strong>
              </span>
              <span className={styles.dropZoneSubtext}>
                Hỗ trợ ảnh, PDF, Word, Excel, log, nén zip/7z (tối đa 10 MB/tệp)
              </span>
            </div>
          )}
        </div>

        {/* Liên kết tham chiếu */}
        <div className={styles.fieldBlock}>
          {links.length > 0 && (
            <>
              <label className={styles.fieldLabel}>
                {`Liên kết tham chiếu (${links.length})`}
              </label>
              <ul className={styles.linkList} aria-label="Liên kết Worklog đã chọn">
                {links.map((link, index) => (
                  <li key={`${link.url}-${index}`} className={styles.linkItem}>
                    <div className={styles.linkItemMain}>
                      <div className={styles.linkIconBadge}>
                        <Icon iconName="Link" />
                      </div>
                      <div className={styles.linkItemDetails}>
                        <span className={styles.linkItemLabel} title={link.label || link.url}>
                          {link.label || link.url}
                        </span>
                        <div className={styles.linkItemMeta}>
                          <a href={link.url} rel="noreferrer" target="_blank" title={link.url}>
                            {link.url}
                          </a>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.itemRemoveButton}
                      disabled={isSubmitting}
                      title="Xóa liên kết"
                      aria-label={`Xóa liên kết ${link.label || link.url}`}
                      onClick={() => setLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                    >
                      <Icon iconName="Cancel" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div
            className={styles.linkAddCard}
            style={{ display: isAddingLink || linkUrl ? "flex" : "none" }}
          >
            <div className={styles.linkAddCardHeader}>
              <span>Thêm liên kết tham chiếu URL (tùy chọn)</span>
              <button
                type="button"
                className={styles.itemRemoveButton}
                title="Đóng"
                aria-label="Đóng ô thêm liên kết"
                onClick={() => {
                  setIsAddingLink(false);
                  setLinkUrl("");
                  setLinkLabel("");
                }}
              >
                <Icon iconName="Cancel" />
              </button>
            </div>
            <div className={styles.linkAddGrid}>
              <input
                className={styles.textInput}
                disabled={isSubmitting}
                id="ticket-worklog-link"
                onChange={(event) => setLinkUrl(event.target.value)}
                placeholder="https://..."
                value={linkUrl}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  } else if (e.key === "Escape") {
                    setIsAddingLink(false);
                  }
                }}
              />
              <input
                className={styles.textInput}
                disabled={isSubmitting}
                aria-label="Nhãn liên kết Worklog"
                onChange={(event) => setLinkLabel(event.target.value)}
                placeholder="Nhãn liên kết (tùy chọn)"
                value={linkLabel}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  } else if (e.key === "Escape") {
                    setIsAddingLink(false);
                  }
                }}
              />
            </div>
            <div className={styles.linkAddActions}>
              <button
                type="button"
                className={styles.addLinkButton}
                disabled={isSubmitting || !linkUrl.trim()}
                onClick={addLink}
              >
                <Icon iconName="Link" style={{ marginRight: 6 }} />
                Thêm liên kết
              </button>
              <button
                type="button"
                className={styles.cancelAddLinkButton}
                disabled={isSubmitting}
                onClick={() => {
                  setIsAddingLink(false);
                  setLinkUrl("");
                  setLinkLabel("");
                }}
              >
                Hủy
              </button>
            </div>
          </div>

          {!isAddingLink && !linkUrl && (
            <button
              type="button"
              className={styles.toggleAddLinkButton}
              disabled={isSubmitting}
              onClick={() => setIsAddingLink(true)}
            >
              <Icon iconName="Link" />
              <span>{links.length > 0 ? "+ Thêm liên kết khác" : "+ Thêm liên kết tham chiếu URL (tùy chọn)"}</span>
            </button>
          )}
        </div>
      </div>

      {validationError && (
        <p className={styles.validationError} role="alert">
          {validationError}
        </p>
      )}

      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting}
          iconName="AddNotes"
          label={isSubmitting ? "Đang lưu..." : "Ghi nhận nhật ký xử lý"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};

function isAllowedWorklogUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
