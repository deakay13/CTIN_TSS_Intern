import * as React from "react";
import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
} from "@fluentui/react";

import { ModalPrimaryButton, ModalSecondaryButton, SidePanel } from "@core/ui";
import { useIsMobile } from "@core/hooks";

import type {
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityImportPreview,
  IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";
import { EmployeeCapabilityExcelService } from "../../services/EmployeeCapabilityExcelService";

export interface IEmployeeCapabilityImportDialogProps {
  readonly isOpen: boolean;
  readonly snapshot: IEmployeeCapabilitySnapshot;
  readonly isSaving: boolean;
  readonly errorMessage?: string;
  onDismiss(): void;
  onImport(drafts: readonly IEmployeeCapabilityDraft[]): Promise<number | undefined>;
  onImported(count: number): void;
}

const summaryCard = (label: string, value: number, color: string): React.ReactElement => (
  <div style={{ flex: "1 1 130px", minWidth: 120, padding: 12, border: "1px solid #e2e8f0", borderRadius: 8, background: "#ffffff" }}>
    <div style={{ fontSize: 12, color: "#64748b", marginBottom: 4 }}>{label}</div>
    <div style={{ fontSize: 22, lineHeight: 1.2, fontWeight: 700, color }}>{value}</div>
  </div>
);

export const EmployeeCapabilityImportDialog: React.FC<IEmployeeCapabilityImportDialogProps> = ({
  isOpen,
  snapshot,
  isSaving,
  errorMessage,
  onDismiss,
  onImport,
  onImported,
}) => {
  const isMobile = useIsMobile();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const requestId = React.useRef(0);
  const [fileName, setFileName] = React.useState("");
  const [isReading, setIsReading] = React.useState(false);
  const [readError, setReadError] = React.useState<string>();
  const [preview, setPreview] = React.useState<IEmployeeCapabilityImportPreview>();

  const reset = React.useCallback(() => {
    requestId.current += 1;
    setFileName("");
    setIsReading(false);
    setReadError(undefined);
    setPreview(undefined);
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  React.useEffect(() => {
    if (isOpen) reset();
  }, [isOpen, reset]);

  React.useEffect(() => () => {
    requestId.current += 1;
  }, []);

  const inspectFile = React.useCallback(async (file?: File): Promise<void> => {
    if (!file) return;
    const currentRequest = ++requestId.current;
    setFileName(file.name);
    setPreview(undefined);
    setReadError(undefined);
    if (file.size > 10 * 1024 * 1024) {
      setReadError("File Excel không được vượt quá 10 MB.");
      return;
    }
    setIsReading(true);
    try {
      const nextPreview = await EmployeeCapabilityExcelService.preview(file, snapshot);
      if (requestId.current === currentRequest) setPreview(nextPreview);
    } catch (error) {
      if (requestId.current === currentRequest) {
        setReadError(error instanceof Error ? error.message : "Không thể kiểm tra file Excel.");
      }
    } finally {
      if (requestId.current === currentRequest) setIsReading(false);
    }
  }, [snapshot]);

  const newDrafts = (preview?.rows || [])
    .filter((row) => row.outcome === "new" && row.draft)
    .map((row) => row.draft as IEmployeeCapabilityDraft);
  const issueRows = (preview?.rows || []).filter((row) => row.issues.length > 0).slice(0, 50);
  const canImport = Boolean(preview && preview.errorRows === 0 && newDrafts.length > 0 && !isReading && !isSaving);

  const submit = async (): Promise<void> => {
    if (!canImport) return;
    const count = await onImport(newDrafts);
    if (count === undefined) return;
    onImported(count);
    onDismiss();
  };

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={() => { if (!isSaving) onDismiss(); }}
      title="Nhập năng lực từ Excel"
      headerIcon="ExcelDocument"
      width="wide"
      allowFullscreen
      isBlocking={isSaving}
      closeOnOverlayClick={!isSaving}
      footer={(
        <Stack horizontal={!isMobile} tokens={{ childrenGap: 8 }} horizontalAlign="end" style={{ width: "100%" }}>
          <ModalSecondaryButton style={{ minHeight: isMobile ? 44 : 36, width: isMobile ? "100%" : "auto" }} disabled={isSaving} onClick={onDismiss}>Hủy bỏ</ModalSecondaryButton>
          <ModalPrimaryButton style={{ minHeight: isMobile ? 44 : 36, width: isMobile ? "100%" : "auto" }} disabled={!canImport} loading={isSaving} onClick={() => void submit()}>
            {preview?.newRows ? `Xác nhận nhập ${preview.newRows} năng lực` : "Xác nhận nhập"}
          </ModalPrimaryButton>
        </Stack>
      )}
    >
      <Stack tokens={{ childrenGap: 16 }}>
        {(readError || errorMessage) && (
          <MessageBar messageBarType={MessageBarType.error} role="alert">
            {readError || errorMessage}
          </MessageBar>
        )}

        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}>File Excel</div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Chọn file Excel ma trận năng lực"
            disabled={isReading || isSaving}
            style={{ display: "none" }}
            onChange={(event) => void inspectFile(event.currentTarget.files?.[0])}
          />
          <Stack horizontal={!isMobile} verticalAlign="center" tokens={{ childrenGap: 10 }}>
            <DefaultButton
              text="Chọn file Excel"
              iconProps={{ iconName: "OpenFile" }}
              disabled={isReading || isSaving}
              styles={{
                root: {
                  minHeight: 44,
                  width: isMobile ? "100%" : "auto",
                  borderRadius: 6,
                  background: "#ffffff",
                  borderColor: "#107c41",
                  color: "#107c41",
                  boxShadow: "0 1px 2px rgba(16,124,65,0.15)",
                  transition: "all 0.15s ease-in-out",
                },
                rootHovered: {
                  background: "#f0fdf4",
                  borderColor: "#0b6a37",
                  color: "#0b6a37",
                  boxShadow: "0 2px 5px rgba(16,124,65,0.2)",
                },
                rootPressed: {
                  background: "#dcfce7",
                  borderColor: "#084e28",
                  color: "#084e28",
                },
                icon: { color: "#107c41" },
                iconHovered: { color: "#0b6a37" },
                iconPressed: { color: "#084e28" },
                label: { color: "#107c41", fontWeight: 600 },
                labelHovered: { color: "#0b6a37" },
              }}
              onClick={() => inputRef.current?.click()}
            />
            <span aria-live="polite" style={{ fontSize: 13, color: fileName ? "#334155" : "#64748b", overflowWrap: "anywhere" }}>
              {fileName || "Chưa chọn file"}
            </span>
          </Stack>
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 7 }}>
            Chỉ nhận file .xlsx theo mẫu, dung lượng tối đa 10 MB. Mỗi dòng là một năng lực của một nhân viên.
          </div>
        </div>

        {isReading && (
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} role="status" aria-live="polite">
            <Spinner size={SpinnerSize.small} />
            <span>Đang kiểm tra dữ liệu Excel...</span>
          </Stack>
        )}

        {!isReading && !preview && !readError && (
          <div style={{ padding: 18, textAlign: "center", border: "1px dashed #cbd5e1", borderRadius: 8, background: "#f8fafc", color: "#64748b" }}>
            <Icon iconName="ExcelDocument" style={{ display: "block", fontSize: 28, color: "#107c41", marginBottom: 8 }} />
            Chọn file Excel để xem kết quả kiểm tra trước khi nhập.
          </div>
        )}

        {preview && (
          <Stack tokens={{ childrenGap: 14 }} aria-label="Kết quả kiểm tra file Excel">
            <Stack horizontal wrap tokens={{ childrenGap: 8 }}>
              {summaryCard("Tổng số dòng", preview.totalRows, "#0f172a")}
              {summaryCard("Sẵn sàng nhập", preview.newRows, "#107c41")}
              {summaryCard("Bỏ qua do trùng", preview.duplicateRows, "#8a6d00")}
              {summaryCard("Dòng cần sửa", preview.errorRows, "#a80000")}
            </Stack>

            {preview.totalRows === 0 && (
              <MessageBar messageBarType={MessageBarType.warning}>File chưa có dòng dữ liệu nào để nhập.</MessageBar>
            )}
            {preview.errorRows > 0 && (
              <MessageBar messageBarType={MessageBarType.error} role="alert">
                Vui lòng sửa tất cả dòng lỗi trong Excel rồi chọn lại file trước khi xác nhận nhập.
              </MessageBar>
            )}
            {preview.errorRows === 0 && preview.newRows > 0 && (
              <MessageBar messageBarType={MessageBarType.success} role="status">
                Dữ liệu hợp lệ. Các bản ghi trùng sẽ được giữ nguyên và bỏ qua.
              </MessageBar>
            )}
            {preview.errorRows === 0 && preview.newRows === 0 && preview.duplicateRows > 0 && (
              <MessageBar messageBarType={MessageBarType.info}>Tất cả năng lực trong file đã tồn tại.</MessageBar>
            )}

            {issueRows.length > 0 && (
              <div role="region" aria-label="Chi tiết dòng cần chú ý" style={{ maxHeight: 280, overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: 8 }}>
                {issueRows.map((row) => (
                  <div key={row.rowNumber} style={{ padding: "10px 12px", borderBottom: "1px solid #e2e8f0", background: row.outcome === "invalid" ? "#fff7f7" : "#fffdf5" }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: row.outcome === "invalid" ? "#a80000" : "#8a6d00" }}>Dòng {row.rowNumber}</div>
                    <ul style={{ margin: "5px 0 0", paddingLeft: 18, color: "#475569", fontSize: 13 }}>
                      {row.issues.map((issue, index) => <li key={`${issue.rowNumber}-${index}`}>{issue.message}</li>)}
                    </ul>
                  </div>
                ))}
                {(preview.rows.filter((row) => row.issues.length > 0).length > issueRows.length) && (
                  <div style={{ padding: 10, color: "#64748b", fontSize: 12 }}>
                    Chỉ hiển thị 50 dòng đầu tiên cần chú ý. Hãy sửa theo số dòng trong file Excel.
                  </div>
                )}
              </div>
            )}
          </Stack>
        )}
      </Stack>
    </SidePanel>
  );
};
