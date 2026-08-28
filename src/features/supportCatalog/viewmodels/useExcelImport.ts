import * as React from "react";
import CatalogExcelTemplateService, { type CatalogImportEntityType } from "../services/CatalogExcelTemplateService";
import CatalogExcelValidatorService, { type ICatalogImportValidationSummary, type ICatalogImportRowResult } from "../services/CatalogExcelValidatorService";

export interface IExcelImportProps {
  entityType: CatalogImportEntityType;
  existingKeys?: Set<string>;
  referencedKeys?: Set<string>;
  customerKeys?: Set<string>;
  slaKeys?: Set<string>;
  teamKeys?: Set<string>;
  deviceKeys?: Set<string>;
  poKeys?: Set<string>;
  vendorKeys?: Set<string>;
  dynamicOptions?: Record<string, readonly string[]>;
  validateKeysAsync?: (keys: string[]) => Promise<Set<string>>;
  onImportConfirm: (validRows: readonly Record<string, string>[]) => Promise<void> | void;
  onClose: () => void;
  fileInputRef: React.MutableRefObject<HTMLInputElement | null>;
}

export const useExcelImport = ({
  entityType,
  existingKeys = new Set(),
  referencedKeys = new Set(),
  customerKeys = new Set(),
  slaKeys = new Set(),
  teamKeys = new Set(),
  deviceKeys = new Set(),
  poKeys = new Set(),
  vendorKeys = new Set(),
  dynamicOptions,
  validateKeysAsync,
  onImportConfirm,
  onClose,
  fileInputRef,
}: IExcelImportProps) => {
  const template = React.useMemo(() => CatalogExcelTemplateService.getTemplate(entityType), [entityType]);

  const [file, setFile] = React.useState<File | null>(null);
  const [validationSummary, setValidationSummary] = React.useState<ICatalogImportValidationSummary | null>(null);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  const resetState = React.useCallback((): void => {
    setFile(null);
    setValidationSummary(null);
    setIsParsing(false);
    setIsSubmitting(false);
    setImportResult(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [fileInputRef]);

  const handleClose = React.useCallback((): void => {
    resetState();
    onClose();
  }, [resetState, onClose]);

  const processSelectedFile = React.useCallback(async (selectedFile: File): Promise<void> => {
    const fileName = selectedFile.name.toLowerCase();
    if (!fileName.endsWith(".xlsx") && !fileName.endsWith(".xls") && !fileName.endsWith(".csv")) {
      setImportResult("Vui lòng chọn hoặc kéo thả tập tin Excel/CSV đúng định dạng (.xlsx, .xls, .csv).");
      return;
    }

    setFile(selectedFile);
    setImportResult(null);
    setIsParsing(true);

    try {
      const summary = await CatalogExcelValidatorService.validateFile(
        entityType,
        selectedFile,
        existingKeys,
        referencedKeys,
        customerKeys,
        slaKeys,
        teamKeys,
        deviceKeys,
        poKeys,
        vendorKeys,
        dynamicOptions
      );

      if (validateKeysAsync && summary.rows.length > 0) {
        const allKeys = summary.rows.map((r: ICatalogImportRowResult) => {
           if (entityType === "customers") return String(r.data.code || "");
           if (entityType === "projects") return String(r.data.code || "");
           if (entityType === "assets") return String(r.data.serialNumber || r.data.assetCode || "");
           return "";
        }).filter((k: string) => !!k);
        
        if (allKeys.length > 0) {
          const duplicateKeys = await validateKeysAsync(allKeys);
          if (duplicateKeys.size > 0) {
             summary.rows.forEach((r: ICatalogImportRowResult) => {
                let mainKey = "";
                if (entityType === "customers") mainKey = String(r.data.code || "");
                else if (entityType === "projects") mainKey = String(r.data.code || "");
                else if (entityType === "assets") mainKey = String(r.data.serialNumber || r.data.assetCode || "");
                
                if (mainKey && duplicateKeys.has(mainKey.toLowerCase())) {
                   r.errors.push(`Mã/S/N '${mainKey}' đã tồn tại sẵn trên hệ thống.`);
                   r.isValid = false;
                }
             });
             
             summary.validRows = summary.rows.filter((r: ICatalogImportRowResult) => r.isValid).length;
             summary.invalidRows = summary.rows.length - summary.validRows;
             (summary as any).isValid = summary.invalidRows === 0;
          }
        }
      }

      setValidationSummary(summary);
    } catch (err) {
      setImportResult(err instanceof Error ? err.message : "Đã xảy ra lỗi khi đọc tập tin Excel.");
    } finally {
      setIsParsing(false);
    }
  }, [entityType, existingKeys, referencedKeys, customerKeys, slaKeys, teamKeys, deviceKeys, poKeys, vendorKeys, dynamicOptions, validateKeysAsync]);

  const handleFileChange = React.useCallback((e: React.ChangeEvent<HTMLInputElement>): void => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      void processSelectedFile(selectedFile);
    }
  }, [processSelectedFile]);

  const handleDragOver = React.useCallback((e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  }, [isDragging]);

  const handleDragLeave = React.useCallback((e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = React.useCallback((e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      void processSelectedFile(droppedFile);
    }
  }, [processSelectedFile]);

  const handleConfirm = React.useCallback(async (): Promise<void> => {
    if (!validationSummary || validationSummary.validRows === 0) return;
    const validData = validationSummary.rows.filter((r) => r.isValid).map((r) => r.data);
    setImportResult(null);
    setIsSubmitting(true);
    try {
      await onImportConfirm(validData);
      if (validationSummary.invalidRows > 0) {
        const remainingInvalidRows = validationSummary.rows.filter((r) => !r.isValid);
        setValidationSummary({
          entityType,
          totalRows: remainingInvalidRows.length,
          validRows: 0,
          invalidRows: remainingInvalidRows.length,
          rows: remainingInvalidRows,
        });
      } else {
        handleClose();
      }
    } catch (err: any) {
      setImportResult(err instanceof Error ? err.message : "Không thể nhập dữ liệu vào hệ thống.");
    } finally {
      setIsSubmitting(false);
    }
  }, [validationSummary, onImportConfirm, entityType, handleClose]);

  const handleDownloadTemplate = React.useCallback(async (): Promise<void> => {
    try {
      await CatalogExcelTemplateService.downloadTemplate(entityType, dynamicOptions);
    } catch (err) {
      setImportResult("Không thể tạo file Excel mẫu.");
    }
  }, [entityType, dynamicOptions]);

  return {
    template,
    file,
    validationSummary,
    isParsing,
    isSubmitting,
    importResult,
    isDragging,
    resetState,
    handleClose,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleConfirm,
    handleDownloadTemplate,
  };
};
