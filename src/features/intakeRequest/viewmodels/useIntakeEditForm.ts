import * as React from "react";
import type { TicketSource } from "@features/supportCore";
import type { IIntakeUpdatePayload, IIntakeRequest, IIntakeAttachment } from "../models/IIntakeRequest";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

export interface IUseIntakeEditFormOptions {
  isOpen: boolean;
  onClose: () => void;
  context?: WebPartContext;
  item?: IIntakeRequest;
  onUpdate(payload: IIntakeUpdatePayload): Promise<void>;
}

export function useIntakeEditForm({ isOpen, onClose, context, item, onUpdate }: IUseIntakeEditFormOptions) {
  const [source, setSource] = React.useState<TicketSource>("Hotline");
  const [senderName, setSenderName] = React.useState("");
  const [senderEmail, setSenderEmail] = React.useState("");
  const [senderPhone, setSenderPhone] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [content, setContent] = React.useState("");
  const [sourceReferenceUrl, setSourceReferenceUrl] = React.useState("");
  const [note, setNote] = React.useState("");

  const [selectedCustomerKey, setSelectedCustomerKey] = React.useState("");
  const [customerOptions, setCustomerOptions] = React.useState<{ value: string; label: string; code?: string; name?: string; phone?: string; email?: string; id?: number | string }[]>([]);

  const [selectedProjectKey, setSelectedProjectKey] = React.useState("");
  const [serial, setSerial] = React.useState("");
  const [selectedDeviceKey, setSelectedDeviceKey] = React.useState("");
  const [projectOptions, setProjectOptions] = React.useState<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]>([]);
  const [assetOptions, setAssetOptions] = React.useState<{ value: string; label: string; serial?: string; name?: string; code?: string; projectId?: string | number }[]>([]);

  const [existingAttachments, setExistingAttachments] = React.useState<readonly IIntakeAttachment[]>([]);
  const [deletedAttachmentNames, setDeletedAttachmentNames] = React.useState<string[]>([]);
  const [newAttachments, setNewAttachments] = React.useState<{ fileName: string; fileUrl: string; isImage?: boolean; file?: File }[]>([]);
  const [previewImage, setPreviewImage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();
  const [initialMappingDone, setInitialMappingDone] = React.useState(false);

  const lastItemIdRef = React.useRef<number | undefined>(undefined);

  const isMatch = (a?: string | number, b?: string | number): boolean => {
    if (a === undefined || a === null || b === undefined || b === null) return false;
    return String(a).toLowerCase().trim() === String(b).toLowerCase().trim();
  };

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
      }).catch(err => console.error("[IntakeEditForm] Load options error:", err));
    }
    return () => { isMounted = false; };
  }, [isOpen, context]);

  React.useEffect(() => {
    if (isOpen && item) {
      if (lastItemIdRef.current !== item.id) {
        lastItemIdRef.current = item.id;
        setInitialMappingDone(false);
        setSource((item.source as TicketSource) || "Hotline");
        setSenderName(item.senderName || "");
        setSenderEmail(item.senderEmail || "");
        setSenderPhone(item.senderPhone || "");
        setSerial(item.suggestedSerial || "");
        setSelectedDeviceKey(item.suggestedDeviceId ? String(item.suggestedDeviceId) : "");
        setSubject(item.subject || "");
        setContent(item.content || item.bodyOriginal || "");
        setSourceReferenceUrl(item.sourceReferenceUrl || "");
        setNote(item.note || "");
        setExistingAttachments(item.attachments || []);
        setDeletedAttachmentNames([]);
        setNewAttachments([]);
        setErrorMsg(undefined);
      }
    }
  }, [isOpen, item]);

  React.useEffect(() => {
    if (isOpen && item && !initialMappingDone && customerOptions.length > 0 && projectOptions.length > 0) {
      setInitialMappingDone(true);
      
      let custKey = item.suggestedCustomerId ? String(item.suggestedCustomerId) : "";
      if (custKey) {
        const foundCust = customerOptions.find((c) => isMatch(c.id, custKey) || isMatch(c.value, custKey));
        if (foundCust) custKey = foundCust.value;
      }

      let projKey = item.suggestedProjectId ? String(item.suggestedProjectId) : "";
      if (projKey) {
        const foundProj = projectOptions.find((p) => isMatch(p.id, projKey) || isMatch(p.value, projKey));
        if (foundProj) projKey = foundProj.value;
      }

      setSelectedCustomerKey(custKey);
      setSelectedProjectKey(projKey);

      if (custKey && (!item.senderPhone || !item.senderPhone.trim())) {
        const foundCust = customerOptions.find((c) => isMatch(c.id, custKey) || isMatch(c.value, custKey) || isMatch(c.code, custKey) || isMatch(c.name, custKey));
        if (foundCust && foundCust.phone) {
          setSenderPhone(foundCust.phone);
        }
      }
    }
  }, [isOpen, item, customerOptions, projectOptions, assetOptions, initialMappingDone]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!item) return;
    setErrorMsg(undefined);

    if (!senderName.trim()) { setErrorMsg("Vui lòng nhập Họ tên người gửi."); return; }
    if (!senderEmail.trim() || !senderEmail.includes("@")) { setErrorMsg("Vui lòng nhập Email người gửi hợp lệ."); return; }
    if (!subject.trim()) { setErrorMsg("Vui lòng nhập Tiêu đề yêu cầu."); return; }
    if (!content.trim()) { setErrorMsg("Vui lòng nhập Nội dung chi tiết."); return; }

    setIsSubmitting(true);
    try {
      await onUpdate({
        intakeId: item.id,
        source,
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        senderPhone: senderPhone.trim() || undefined,
        subject: subject.trim(),
        content: content.trim(),
        sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
        note: note.trim() || undefined,
        suggestedCustomerId: selectedCustomerKey || undefined,
        suggestedProjectId: selectedProjectKey || undefined,
        suggestedDeviceId: selectedDeviceKey || undefined,
        suggestedSerial: serial.trim() || undefined,
        deletedAttachmentNames,
        attachments: newAttachments,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Cập nhật yêu cầu thất bại.");
    } finally {
      setIsSubmitting(false);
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
    note, setNote,
    selectedCustomerKey, setSelectedCustomerKey,
    customerOptions,
    selectedProjectKey, setSelectedProjectKey,
    projectOptions,
    serial, setSerial,
    selectedDeviceKey, setSelectedDeviceKey,
    assetOptions,
    existingAttachments, setExistingAttachments,
    deletedAttachmentNames, setDeletedAttachmentNames,
    newAttachments, setNewAttachments,
    previewImage, setPreviewImage,
    isSubmitting,
    errorMsg, setErrorMsg,
    handleSubmit,
  };
}
