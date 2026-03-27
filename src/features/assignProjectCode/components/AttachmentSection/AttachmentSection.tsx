import * as React from "react";
import type { UseAttachmentsReturn } from "../../viewmodels/form/useAttachments";
import { ALLOWED_EXTENSIONS, MAX_ATTACHMENT_SIZE } from "../../config/constants";
import { Icon } from "@fluentui/react/lib/Icon";
import { Spinner, SpinnerSize } from "@fluentui/react/lib/Spinner";
import { useToast } from "@core/ui";
import { formatFileSize, getFileIcon } from "./utils";
import styles from "./AttachmentSection.module.scss";

interface AttachmentSectionProps {
  attachments: UseAttachmentsReturn;
  itemId?: number;
  readOnly?: boolean;
}

// ── Component ────────────────────────────────────────────────────────────────────

export const AttachmentSection: React.FC<AttachmentSectionProps> = ({
  attachments: hook,
  itemId,
  readOnly = false,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = React.useState(false);
  const toast = useToast();

  const allFiles = hook.attachments;
  const pending = hook.pendingFiles;
  const hasFiles = allFiles.length > 0 || pending.length > 0;

  // ── Summary calculations ────────────────────────────────────────────────────

  const totalCount = allFiles.length + pending.length;
  const totalSize = React.useMemo(() => {
    const serverSize = allFiles.reduce((sum, f) => sum + (f.length ?? 0), 0);
    const pendingSize = pending.reduce((sum, f) => sum + f.size, 0);
    return serverSize + pendingSize;
  }, [allFiles, pending]);

  // ── Drag-and-drop handlers ─────────────────────────────────────────────────

  const handleDragOver = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!readOnly) setDragActive(true);
    },
    [readOnly],
  );

  const handleDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  }, []);

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (!readOnly && e.dataTransfer.files.length > 0) {
        hook.addFiles(e.dataTransfer.files);
      }
    },
    [readOnly, hook.addFiles],
  );

  const handleFileSelect = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        hook.addFiles(e.target.files);
        e.target.value = "";
      }
    },
    [hook.addFiles],
  );

  const openFilePicker = React.useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // ── Delete with confirmation ──────────────────────────────────────────────

  const handleDeleteServer = React.useCallback(
    async (id: number, fileName: string) => {
      const confirmed = window.confirm(
        `Bạn có chắc muốn xóa "${fileName}"?\nThao tác này không thể hoàn tác.`,
      );
      if (!confirmed) return;

      const success = await hook.deleteServerAttachment(id, fileName);
      if (success) {
        toast.success(`Đã xóa "${fileName}"`);
      }
    },
    [hook.deleteServerAttachment, toast],
  );

  // ── Keyboard handler for dropzone accessibility ───────────────────────────

  const handleDropzoneKeyDown = React.useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openFilePicker();
      }
    },
    [openFilePicker],
  );

  const maxMB = Math.round(MAX_ATTACHMENT_SIZE / (1024 * 1024));
  const acceptExtensions = ALLOWED_EXTENSIONS.join(",");

  return (
    <div className={styles.attachmentSection}>
      <h3 className={styles.sectionTitle}>
        <Icon iconName="Attach" className={styles.sectionIcon} />
        Tập tin đính kèm
      </h3>

      {/* ── Summary bar ─────────────────────────────────────────────────── */}
      {hasFiles && (
        <div className={styles.summaryBar}>
          <Icon iconName="Documentation" className={styles.summaryIcon} />
          <span>
            {totalCount} tập tin
            {totalSize > 0 && <> • {formatFileSize(totalSize)}</>}
          </span>
        </div>
      )}

      {/* ── Loading ─────────────────────────────────────────────────────── */}
      {hook.loading && (
        <div className={styles.loadingMessage}>Đang tải file đính kèm...</div>
      )}

      {/* ── File list ──────────────────────────────────────────────────── */}
      {hasFiles && (
        <div className={styles.fileList}>
          {/* Server-side attachments */}
          {allFiles.map((file) => (
            <div key={file.fileName} className={styles.fileItem}>
              <Icon iconName={getFileIcon(file.fileName)} className={styles.fileIcon} />
              <span className={styles.fileName}>
                <a
                  href={file.absoluteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.fileLink}
                >
                  {file.fileName}
                </a>
                {file.length != null && file.length > 0 && (
                  <span className={styles.fileSize}>
                    {formatFileSize(file.length)}
                  </span>
                )}
              </span>
              {!readOnly && itemId && (
                <button
                  className={styles.deleteButton}
                  onClick={() => handleDeleteServer(itemId, file.fileName)}
                  title="Xóa file"
                  type="button"
                >
                  <Icon iconName="Cancel" />
                </button>
              )}
            </div>
          ))}

          {/* Pending files (not yet uploaded) */}
          {pending.map((file) => {
            const isUploading = hook.uploadingFileName === file.name;
            return (
              <div
                key={file.name}
                className={`${styles.fileItem} ${styles.fileItemPending} ${isUploading ? styles.fileItemUploading : ""}`}
              >
                {isUploading ? (
                  <Spinner size={SpinnerSize.xSmall} className={styles.fileIcon} />
                ) : (
                  <Icon iconName={getFileIcon(file.name)} className={styles.fileIcon} />
                )}
                <span className={styles.fileName}>
                  {file.name}
                  <span className={styles.fileSize}>
                    {formatFileSize(file.size)}
                  </span>
                </span>
                {isUploading ? (
                  <span className={styles.uploadingTag}>Đang tải...</span>
                ) : (
                  <span className={styles.pendingTag}>Chờ lưu</span>
                )}
                {!readOnly && !isUploading && (
                  <button
                    className={styles.deleteButton}
                    onClick={() => hook.removePendingFile(file.name)}
                    title="Bỏ file"
                    type="button"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Empty state ────────────────────────────────────────────────── */}
      {!hook.loading && !hasFiles && (
        <div className={styles.emptyMessage}>Chưa có file đính kèm</div>
      )}

      {/* ── Dropzone ───────────────────────────────────────────────────── */}
      {!readOnly && (
        <div
          className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ""} ${hook.uploading ? styles.dropzoneDisabled : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={openFilePicker}
          onKeyDown={handleDropzoneKeyDown}
          role="button"
          tabIndex={0}
          aria-label="Khu vực tải file — kéo thả hoặc nhấn để chọn file"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={acceptExtensions}
            onChange={handleFileSelect}
            className={styles.hiddenInput}
          />
          <div className={styles.dropzoneIcon}>
            <Icon iconName="Upload" />
          </div>
          <div className={styles.dropzoneText}>
            Kéo thả file vào đây hoặc{" "}
            <span className={styles.dropzoneLink}>chọn file</span>
          </div>
          <div className={styles.dropzoneHint}>
            {ALLOWED_EXTENSIONS.join(", ")} — tối đa {maxMB}MB
          </div>
        </div>
      )}

      {/* ── Errors ─────────────────────────────────────────────────────── */}
      {hook.errors.length > 0 && (
        <div className={styles.errorList}>
          {hook.errors.map((err, i) => (
            <div key={`${err.fileName}-${i}`} className={styles.errorItem}>
              <strong>{err.fileName}</strong>: {err.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AttachmentSection;
