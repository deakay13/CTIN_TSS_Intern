import * as React from "react";
import type { TicketSource } from "@features/supportCore";
import type { IQuickIntakePayload } from "../models/IIntakeRequest";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

export interface IUseIntakeSubmissionFormOptions {
  isOpen: boolean;
  onClose: () => void;
  context?: WebPartContext;
  onCheckDuplicate?: (payload: Partial<IQuickIntakePayload>) => Promise<boolean>;
  onSubmit(payload: IQuickIntakePayload): Promise<void>;
}

export function useIntakeSubmissionForm({ isOpen, onClose, context, onCheckDuplicate, onSubmit }: IUseIntakeSubmissionFormOptions) {
  const [source, setSource] = React.useState<TicketSource>("Hotline");
  const [senderName, setSenderName] = React.useState("");
  const [senderEmail, setSenderEmail] = React.useState("");
  const [senderPhone, setSenderPhone] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [content, setContent] = React.useState("");
  const [sourceReferenceUrl, setSourceReferenceUrl] = React.useState("");
  const [sourceMessageId, setSourceMessageId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [attachments, setAttachments] = React.useState<{ fileName: string; fileUrl: string; isImage?: boolean; file?: File }[]>([]);

  const [selectedCustomerKey, setSelectedCustomerKey] = React.useState("");
  const [customerOptions, setCustomerOptions] = React.useState<{ value: string; label: string; code?: string; name?: string; phone?: string; email?: string; id?: number | string }[]>([]);

  const [selectedProjectKey, setSelectedProjectKey] = React.useState("");
  const [serial, setSerial] = React.useState("");
  const [selectedDeviceKey, setSelectedDeviceKey] = React.useState("");
  const [projectOptions, setProjectOptions] = React.useState<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]>([]);
  const [assetOptions, setAssetOptions] = React.useState<{ value: string; label: string; serial?: string; name?: string; code?: string; projectId?: string | number }[]>([]);

  const [previewImage, setPreviewImage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();
  const [isDuplicateConfirmOpen, setIsDuplicateConfirmOpen] = React.useState(false);
  const [pendingPayload, setPendingPayload] = React.useState<IQuickIntakePayload | null>(null);

  React.useEffect(() => {
    let isMounted = true;
    if (isOpen) {
      const catalogRepo = new CatalogLookupRepository(context as any);
      Promise.all([
        catalogRepo.getCustomerOptions(),
        catalogRepo.getProjectOptions(),
        catalogRepo.getAssetOptions(),
      ]).then(([cOpts, pOpts, aOpts]) => {
        if (!isMounted) return;
        setCustomerOptions(cOpts as any[]);
        setProjectOptions(pOpts as any[]);
        setAssetOptions(aOpts as any[]);
      }).catch(err => console.error("[IntakeSubmissionForm] Load options error:", err));

      setSource("Hotline");
      setSenderName("");
      setSenderEmail("");
      setSenderPhone("");
      setSubject("");
      setContent("");
      setSourceReferenceUrl("");
      setSourceMessageId("");
      setNote("");
      setAttachments([]);
      setSelectedCustomerKey("");
      setSelectedProjectKey("");
      setSerial("");
      setSelectedDeviceKey("");
      setErrorMsg(undefined);
    }
    return () => { isMounted = false; };
  }, [isOpen, context]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    if (!senderName.trim()) { setErrorMsg("Vui lòng nhập Họ tên người gửi."); return; }
    if (!senderEmail.trim() || !senderEmail.includes("@")) { setErrorMsg("Vui lòng nhập Email người gửi hợp lệ."); return; }
    if (!subject.trim()) { setErrorMsg("Vui lòng nhập Tiêu đề yêu cầu."); return; }
    if (!content.trim()) { setErrorMsg("Vui lòng nhập Nội dung chi tiết."); return; }

    const payload: IQuickIntakePayload = {
      source,
      senderName: senderName.trim(),
      senderEmail: senderEmail.trim(),
      senderPhone: senderPhone.trim() || undefined,
      subject: subject.trim(),
      content: content.trim(),
      sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
      sourceMessageId: sourceMessageId.trim() || undefined,
      note: note.trim() || undefined,
      suggestedCustomerId: selectedCustomerKey || undefined,
      suggestedProjectId: selectedProjectKey || undefined,
      suggestedDeviceId: selectedDeviceKey || undefined,
      suggestedSerial: serial.trim() || undefined,
      attachments: attachments.map((a) => ({ fileName: a.fileName, fileUrl: a.fileUrl || "", file: a.file, isImage: a.isImage })),
    };

    if (onCheckDuplicate) {
      try {
        const isDup = await onCheckDuplicate(payload);
        if (isDup) {
          setPendingPayload(payload);
          setIsDuplicateConfirmOpen(true);
          return;
        }
      } catch (err) {
        console.error("Duplicate check failed:", err);
      }
    }

    await executeSubmit(payload);
  };

  const executeSubmit = async (payload: IQuickIntakePayload) => {
    setIsSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Tạo yêu cầu tiếp nhận thất bại.");
    } finally {
      setIsSubmitting(false);
      setIsDuplicateConfirmOpen(false);
      setPendingPayload(null);
    }
  };

  return {
    source, setSource,
    senderName, setSenderName,
    senderEmail, setSenderEmail,
    senderPhone, setSenderPhone,
    subject, setSubject,
    content, setContent,
    sourceReferenceUrl, setSourceReferenceUrl,
    sourceMessageId, setSourceMessageId,
    note, setNote,
    selectedCustomerKey, setSelectedCustomerKey,
    customerOptions,
    selectedProjectKey, setSelectedProjectKey,
    projectOptions,
    serial, setSerial,
    selectedDeviceKey, setSelectedDeviceKey,
    assetOptions,
    attachments, setAttachments,
    previewImage, setPreviewImage,
    isSubmitting,
    errorMsg, setErrorMsg,
    isDuplicateConfirmOpen, setIsDuplicateConfirmOpen,
    pendingPayload,
    handleSubmit,
    executeSubmit,
  };
}
