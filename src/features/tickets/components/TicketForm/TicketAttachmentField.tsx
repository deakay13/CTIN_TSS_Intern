import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "../../styles/TicketForm.module.scss";

export interface IAttachmentItem {
  id: string;
  name: string;
  size: number;
  file?: File;
  linkUrl?: string;
  status: "ready" | "uploading" | "error";
  errorMessage?: string;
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
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleFilesAdded = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems: IAttachmentItem[] = Array.from(files).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: file.name,
      size: file.size,
      file,
      status: "ready",
    }));
    onChangeAttachments([...attachments, ...newItems]);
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
    };
    onChangeAttachments([...attachments, newLink]);
    setLinkInput("");
  };

  return (
    <div className={styles.attachmentContainer}>
      <label className={styles.attachmentLabel}>Tài liệu đính kèm</label>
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
          onChange={(e) => handleFilesAdded(e.target.files)}
        />
        <Icon iconName="CloudUpload" className={styles.dropZoneIcon} />
        <span className={styles.dropZoneText}>
          Kéo thả tệp vào đây hoặc <strong>Chọn tệp từ máy tính</strong>
        </span>
        <span className={styles.dropZoneSubtext}>Hỗ trợ tài liệu, hình ảnh và nhật ký hệ thống (tối đa 25 MB)</span>
      </div>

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

      {attachments.length > 0 && (
        <ul className={styles.fileList}>
          {attachments.map((item) => (
            <li className={styles.fileItem} key={item.id}>
              <Icon iconName={item.linkUrl ? "Link" : "Attach"} className={styles.fileIcon} />
              <span className={styles.fileName} title={item.name}>
                {item.name}
              </span>
              {item.size > 0 && <span className={styles.fileSize}>{formatFileSize(item.size)}</span>}
              {!disabled && (
                <button
                  type="button"
                  className={styles.removeFileBtn}
                  title="Xóa tệp này"
                  onClick={() => handleRemove(item.id)}
                >
                  Xóa
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
