import * as React from "react";
import type { ISharePointAttachment } from "@core/models";
import type AssignProjectCodeService from "../../services/AssignProjectCodeService";
import {
  ALLOWED_EXTENSIONS,
  MAX_ATTACHMENT_SIZE,
  MAX_ATTACHMENT_COUNT,
} from "../../config/constants";
import { createLogger } from "@core/helper";

const logger = createLogger("useAttachments");

export interface IAttachmentError {
  fileName: string;
  reason: string;
}

export const useAttachments = (
  service: AssignProjectCodeService,
  year: number,
  bu: string,
) => {
  const [attachments, setAttachments] = React.useState<ISharePointAttachment[]>(
    [],
  );
  const [pendingFiles, setPendingFiles] = React.useState<File[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [uploadingFileName, setUploadingFileName] = React.useState<
    string | null
  >(null);
  const [errors, setErrors] = React.useState<IAttachmentError[]>([]);

  // ── Load attachments for an existing item ────────────────────────────────────

  const loadAttachments = React.useCallback(
    async (itemId: number) => {
      if (!itemId || !bu) return;
      setLoading(true);
      try {
        const files = await service.getProjectAttachments(year, bu, itemId);
        setAttachments(files);
        logger.table({
          action: "loadAttachments",
          itemId,
          count: files.length,
        });
      } catch (err) {
        logger.error("Failed to load attachments:", err);
        setAttachments([]);
      } finally {
        setLoading(false);
      }
    },
    [service, year, bu],
  );

  // ── Validate files ───────────────────────────────────────────────────────────

  const validateFile = React.useCallback(
    (file: File, currentTotalCount: number): string | null => {
      const ext = `.${file.name.split(".").pop()?.toLowerCase()}`;
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        return `Định dạng "${ext}" không được hỗ trợ. Chỉ chấp nhận: ${ALLOWED_EXTENSIONS.join(", ")}`;
      }
      if (file.size > MAX_ATTACHMENT_SIZE) {
        const maxMB = Math.round(MAX_ATTACHMENT_SIZE / (1024 * 1024));
        return `File vượt quá ${maxMB}MB`;
      }
      // Check for duplicate names across existing + pending
      const allNames = [
        ...attachments.map((a) => a.fileName),
        ...pendingFiles.map((f) => f.name),
      ];
      if (allNames.includes(file.name)) {
        return `File "${file.name}" đã tồn tại`;
      }
      // Check max file count
      if (currentTotalCount >= MAX_ATTACHMENT_COUNT) {
        return `Đã đạt giới hạn ${MAX_ATTACHMENT_COUNT} file`;
      }
      return null;
    },
    [attachments, pendingFiles],
  );

  // ── Add files to pending queue ───────────────────────────────────────────────

  const addFiles = React.useCallback(
    (fileList: FileList | File[]) => {
      setErrors([]); // Auto-clear previous errors
      const files = Array.from(fileList);
      const newErrors: IAttachmentError[] = [];
      const validFiles: File[] = [];
      let currentTotal = attachments.length + pendingFiles.length;

      for (const file of files) {
        const error = validateFile(file, currentTotal);
        if (error) {
          newErrors.push({ fileName: file.name, reason: error });
        } else {
          validFiles.push(file);
          currentTotal++;
        }
      }

      if (newErrors.length > 0) {
        setErrors(newErrors);
      }
      if (validFiles.length > 0) {
        setPendingFiles((prev) => [...prev, ...validFiles]);
      }
    },
    [validateFile, attachments.length, pendingFiles.length],
  );

  // ── Remove a pending file ────────────────────────────────────────────────────

  const removePendingFile = React.useCallback((fileName: string) => {
    setPendingFiles((prev) => prev.filter((f) => f.name !== fileName));
  }, []);

  // ── Delete a server-side attachment ──────────────────────────────────────────

  const deleteServerAttachment = React.useCallback(
    async (itemId: number, fileName: string) => {
      try {
        await service.deleteProjectAttachment(year, bu, itemId, fileName);
        setAttachments((prev) => prev.filter((a) => a.fileName !== fileName));
        logger.table({ action: "deleteAttachment", itemId, fileName });
        return true; // Signal success to caller
      } catch (err) {
        logger.error(`Failed to delete attachment "${fileName}":`, err);
        setErrors([
          { fileName, reason: `Không thể xóa file: ${String(err)}` },
        ]);
        return false;
      }
    },
    [service, year, bu],
  );

  // ── Upload all pending files ─────────────────────────────────────────────────

  const uploadPendingFiles = React.useCallback(
    async (itemId: number) => {
      if (pendingFiles.length === 0) return;
      setUploading(true);
      const uploadErrors: IAttachmentError[] = [];
      const uploaded: ISharePointAttachment[] = [];

      for (const file of pendingFiles) {
        try {
          setUploadingFileName(file.name);
          const buffer = await file.arrayBuffer();
          const result = await service.uploadProjectAttachment(
            year,
            bu,
            itemId,
            file.name,
            buffer,
          );
          uploaded.push(result);
        } catch (err) {
          uploadErrors.push({
            fileName: file.name,
            reason: `Upload thất bại: ${String(err)}`,
          });
        }
      }

      setUploadingFileName(null);
      setAttachments((prev) => [...prev, ...uploaded]);
      setPendingFiles([]);
      if (uploadErrors.length > 0) {
        setErrors(uploadErrors);
      }
      setUploading(false);

      logger.table({
        action: "uploadPendingFiles",
        itemId,
        uploaded: uploaded.length,
        failed: uploadErrors.length,
      });
    },
    [service, year, bu, pendingFiles],
  );

  // ── Clear errors ─────────────────────────────────────────────────────────────

  const clearErrors = React.useCallback(() => setErrors([]), []);

  return {
    attachments,
    pendingFiles,
    loading,
    uploading,
    uploadingFileName,
    errors,

    loadAttachments,
    addFiles,
    removePendingFile,
    deleteServerAttachment,
    uploadPendingFiles,
    clearErrors,
  };
};

export type UseAttachmentsReturn = ReturnType<typeof useAttachments>;
