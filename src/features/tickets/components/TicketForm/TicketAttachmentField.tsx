import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "../../styles/TicketForm.module.scss";
import {
  TICKET_ATTACHMENT_ACCEPT,
  ticketAttachmentValidationMessage,
  validateTicketAttachment,
} from "../../services/policies/TicketAttachmentPolicy";

export interface IAttachmentItem {
  id: string;
  name: string;
  size: number;
  file?: File;
  linkUrl?: string;
  status: "ready" | "uploading" | "error";
  errorMessage?: string;
  isExisting?: boolean;
}

export interface ITicketAttachmentFieldProps {
  disabled?: boolean;
  attachments: readonly IAttachmentItem[];
  onChangeAttachments(attachments: readonly IAttachmentItem[]): void;
}

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

export const TicketAttachmentField: React.FC<ITicketAttachmentFieldProps> = ({
  disabled = false,
  attachments,
  onChangeAttachments,
}) => {
  const [isDragOver, setIsDragOver] = React.useState(false);
  const [linkInput, setLinkInput] = React.useState("");
  const [validationError, setValidationError] = React.useState<string>();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const isImageFile = (fileName: string): boolean => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    return ext ? ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(ext) : false;
  };

  const getFileIcon = (item: IAttachmentItem): string => {
    if (isImageFile(item.name)) return "FileImage";
    if (item.linkUrl) return "Link";
    return "Attach";
  };

  const isExistingItem = (item: IAttachmentItem): boolean =>
    item.isExisting === true || item.id.startsWith("intake_") || Boolean(item.linkUrl);

  const existingAttachments = React.useMemo(
    () => attachments.filter(isExistingItem),
    [attachments],
  );

  const newAttachments = React.useMemo(
    () => attachments.filter((item) => !isExistingItem(item)),
    [attachments],
  );

  const hasAttachments = attachments.length > 0;

  const handleFilesAdded = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const validItems: IAttachmentItem[] = [];
    const invalidItems: { name: string; message: string }[] = [];

    Array.from(files).forEach((file) => {
      const validationCode = validateTicketAttachment({
        name: file.name,
        file,
        size: file.size,
        contentType: file.type,
      });
      if (validationCode) {
        invalidItems.push({ name: file.name, message: ticketAttachmentValidationMessage(validationCode) });
        return;
      }
      validItems.push({
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        name: file.name,
        size: file.size,
        file,
        status: "ready",
        isExisting: false,
      });
    });

    if (invalidItems.length > 0) {
      const details = invalidItems.slice(0, 3).map((item) => `${item.name}: ${item.message}`).join("; ");
      const suffix = invalidItems.length > 3 ? ` và ${invalidItems.length - 3} tệp khác` : "";
      setValidationError(`Không thể thêm tệp. ${details}${suffix}.`);
    } else {
      setValidationError(undefined);
    }

    if (validItems.length > 0) onChangeAttachments([...attachments, ...validItems]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (disabled) return;
    handleFilesAdded(e.dataTransfer.files);
  };

  const handleRemove = (id: string) => {
    onChangeAttachments(attachments.filter((item) => item.id !== id));
  };

  const handleAddLink = () => {
    const url = linkInput.trim();
    if (!url) return;
    const newLink: IAttachmentItem = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: url,
      size: 0,
      linkUrl: url,
      status: "ready",
      isExisting: false,
    };
    onChangeAttachments([...attachments, newLink]);
    setLinkInput("");
  };

  return (
    <div className={styles.attachmentContainer}>
      <label className={styles.attachmentLabel}>Tài liệu đính kèm</label>

      {/* Danh sách tệp đính kèm hiện có (từ yêu cầu tiếp nhận hoặc hệ thống) */}
      {existingAttachments.length > 0 && (
        <div className={styles.attachmentGroup}>
          <span className={styles.attachmentGroupTitle}>
            {`Tệp đính kèm hiện có (${existingAttachments.length}):`}
          </span>
          <div className={styles.attachmentChips}>
            {existingAttachments.map((item) => (
              <div key={item.id} className={styles.attachmentChipExisting}>
                <Icon iconName={getFileIcon(item)} className={styles.attachmentChipIconExisting} />
                {item.linkUrl ? (
                  <a
                    href={item.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.attachmentChipLink}
                    title={`${item.name}${item.size > 0 ? ` (${formatFileSize(item.size)})` : ""}`}
                  >
                    {item.name}
                  </a>
                ) : (
                  <span
                    className={styles.attachmentChipName}
                    title={`${item.name}${item.size > 0 ? ` (${formatFileSize(item.size)})` : ""}`}
                  >
                    {item.name}
                  </span>
                )}
                {!disabled && (
                  <button
                    type="button"
                    className={styles.attachmentChipRemove}
                    title={`Xóa ${item.name}`}
                    aria-label={`Xóa ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(item.id);
                    }}
                  >
                    <Icon iconName="Cancel" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Danh sách tệp mới đính kèm thêm */}
      {newAttachments.length > 0 && (
        <div className={styles.attachmentGroup}>
          <span className={styles.attachmentGroupTitleNew}>
            {`Tệp mới đính kèm thêm (${newAttachments.length}):`}
          </span>
          <div className={styles.attachmentChips}>
            {newAttachments.map((item) => (
              <div key={item.id} className={styles.attachmentChipNew}>
                <Icon iconName={getFileIcon(item)} className={styles.attachmentChipIconNew} />
                {item.linkUrl ? (
                  <a
                    href={item.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.attachmentChipLink}
                    title={`${item.name}${item.size > 0 ? ` (${formatFileSize(item.size)})` : ""}`}
                  >
                    {item.name}
                  </a>
                ) : (
                  <span
                    className={styles.attachmentChipNameNew}
                    title={`${item.name}${item.size > 0 ? ` (${formatFileSize(item.size)})` : ""}`}
                  >
                    {item.name}
                  </span>
                )}
                {!disabled && (
                  <button
                    type="button"
                    className={styles.attachmentChipRemoveNew}
                    title={`Xóa ${item.name}`}
                    aria-label={`Xóa ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(item.id);
                    }}
                  >
                    <Icon iconName="Cancel" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(validationError || attachments.some((item) => item.errorMessage)) && (
        <div className={styles.attachmentValidationError} role="alert">
          {validationError || attachments.filter((item) => item.errorMessage).map((item) => `${item.name}: ${item.errorMessage}`).join("; ")}
        </div>
      )}

      {/* Dòng nhập link ẩn */}
      <div className={styles.linkAddRow} style={{ display: "none" }}>
        <input
          type="url"
          className={styles.linkInput}
          placeholder="Hoặc dán liên kết tài liệu đính kèm (URL)..."
          value={linkInput}
          disabled={disabled}
          onChange={(e) => setLinkInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddLink();
            }
          }}
        />
        <button
          type="button"
          className={styles.addLinkButton}
          disabled={disabled || !linkInput.trim()}
          onClick={handleAddLink}
        >
          Thêm liên kết
        </button>
      </div>

      {/* Khung Dropzone: Lớn khi chưa có tệp, Thu gọn (Compact) khi đã có >= 1 tệp */}
      {hasAttachments ? (
        <div
          className={`${styles.dropZoneCompact} ${isDragOver ? styles.dropZoneCompactActive : ""} ${disabled ? styles.dropZoneDisabled : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (!disabled && fileInputRef.current) fileInputRef.current.click();
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: "none" }}
            multiple
            disabled={disabled}
            accept={TICKET_ATTACHMENT_ACCEPT}
            onChange={(e) => handleFilesAdded(e.target.files)}
          />
          <Icon iconName="CloudUpload" className={styles.dropZoneCompactIcon} />
          <span className={styles.dropZoneCompactText}>
            {isDragOver ? "Thả tập tin/hình ảnh vào đây" : "Kéo thả thêm tệp hoặc Bấm vào đây để chọn thêm..."}
          </span>
          <span className={styles.dropZoneCompactSubtext}>(Tối đa 10 MB)</span>
        </div>
      ) : (
        <div
          className={`${styles.dropZone} ${isDragOver ? styles.dropZoneActive : ""} ${disabled ? styles.dropZoneDisabled : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (!disabled && fileInputRef.current) fileInputRef.current.click();
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: "none" }}
            multiple
            disabled={disabled}
            accept={TICKET_ATTACHMENT_ACCEPT}
            onChange={(e) => handleFilesAdded(e.target.files)}
          />
          <Icon iconName="CloudUpload" className={styles.dropZoneIcon} />
          <span className={styles.dropZoneText}>
            {isDragOver ? "Thả tập tin/hình ảnh vào đây" : (
              <>
                Kéo thả tệp vào đây hoặc <strong>Chọn tệp từ máy tính</strong>
              </>
            )}
          </span>
          <span className={styles.dropZoneSubtext}>Hỗ trợ tài liệu, hình ảnh và nhật ký hệ thống (tối đa 10 MB)</span>
        </div>
      )}
    </div>
  );
};
