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

  const lastAutoNameRef = React.useRef<string>("");

  const isMatch = (a?: string | number, b?: string | number): boolean => {
    if (a === undefined || a === null || b === undefined || b === null) return false;
    return String(a).toLowerCase().trim() === String(b).toLowerCase().trim();
  };

  const formatNameFromEmailUsername = (emailStr: string): string => {
    if (!emailStr) return "";
    const username = emailStr.split("@")[0].trim();
    if (!username) return "";

    const words = username.replace(/[._-]/g, " ").split(/\s+/);
    return words
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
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
      lastAutoNameRef.current = "";
    }
    return () => { isMounted = false; };
  }, [isOpen, context]);

  const handleCustomerChange = (custKey: string) => {
    setSelectedCustomerKey(custKey);
    if (!custKey) return;

    const foundCust = customerOptions.find((c) => c.value === custKey || c.code === custKey || isMatch(c.id, custKey));
    if (foundCust) {
      if (foundCust.email && (!senderEmail || !senderEmail.includes("@"))) {
        setSenderEmail(foundCust.email);
      }
      if (foundCust.phone && !senderPhone) {
        setSenderPhone(foundCust.phone);
      }
      const cName = foundCust.name || foundCust.label;
      if (!senderName || senderName === lastAutoNameRef.current) {
        setSenderName(cName);
        lastAutoNameRef.current = cName;
      }
    }
  };

  const mapFromEmail = (emailStr: string) => {
    const trimmed = emailStr.trim().toLowerCase();
    // STRICT CHECK: Only trigger mapping when an '@' sign is present!
    if (!trimmed || !trimmed.includes("@")) return;

    const parts = trimmed.split("@");
    const domain = parts[1]?.trim();
    if (!domain) return;

    // 1. Matched customer priority: exact email -> domain match -> code/name match in domain
    let matchedCust = customerOptions.find(
      (c) => c.email && c.email.trim().toLowerCase() === trimmed
    );
    if (!matchedCust && domain) {
      matchedCust = customerOptions.find(
        (c) => c.email && c.email.trim().toLowerCase().endsWith(`@${domain}`)
      );
    }
    if (!matchedCust && domain) {
      const domainName = domain.split(".")[0];
      if (domainName && domainName.length >= 2) {
        matchedCust = customerOptions.find(
          (c) =>
            (c.code && c.code.toLowerCase() === domainName) ||
            (c.name && c.name.toLowerCase().includes(domainName))
        );
      }
    }

    if (matchedCust) {
      setSelectedCustomerKey(matchedCust.value);
      if (matchedCust.phone && !senderPhone) {
        setSenderPhone(matchedCust.phone);
      }
      const cName = matchedCust.name || matchedCust.label;
      if (!senderName || senderName === lastAutoNameRef.current) {
        setSenderName(cName);
        lastAutoNameRef.current = cName;
      }

      // Auto-map project belonging to matched customer
      const custProj = projectOptions.find(
        (p) =>
          isMatch(p.customerId, matchedCust?.id) ||
          isMatch(p.customerCode, matchedCust?.code) ||
          isMatch(p.customerName, matchedCust?.name)
      );
      if (custProj) {
        setSelectedProjectKey(custProj.value);

        // Auto-map asset & serial belonging to matched project
        const projAsset = assetOptions.find(
          (a) => isMatch(a.projectId, custProj.id) || isMatch(a.projectId, custProj.value)
        );
        if (projAsset) {
          setSelectedDeviceKey(projAsset.value);
          if (projAsset.serial) {
            setSerial(projAsset.serial);
          }
        }
      }
    } else {
      // Email does NOT match database -> map username before @ (e.g. khang -> Khang)
      const formattedName = formatNameFromEmailUsername(trimmed);
      if (formattedName && (!senderName || senderName === lastAutoNameRef.current)) {
        setSenderName(formattedName);
        lastAutoNameRef.current = formattedName;
      }
    }
  };

  const mapFromPhone = (phoneStr: string) => {
    const cleaned = phoneStr.replace(/\D/g, "");
    if (!cleaned || cleaned.length < 8) return;

    const matchedCust = customerOptions.find((c) => {
      if (!c.phone) return false;
      const custCleaned = c.phone.replace(/\D/g, "");
      return custCleaned === cleaned || (custCleaned.length >= 8 && (custCleaned.endsWith(cleaned) || cleaned.endsWith(custCleaned)));
    });

    if (matchedCust) {
      setSelectedCustomerKey(matchedCust.value);
      if (matchedCust.email && (!senderEmail || !senderEmail.includes("@"))) {
        setSenderEmail(matchedCust.email);
      }
      const cName = matchedCust.name || matchedCust.label;
      if (!senderName || senderName === lastAutoNameRef.current) {
        setSenderName(cName);
        lastAutoNameRef.current = cName;
      }

      const custProj = projectOptions.find(
        (p) =>
          isMatch(p.customerId, matchedCust?.id) ||
          isMatch(p.customerCode, matchedCust?.code) ||
          isMatch(p.customerName, matchedCust?.name)
      );
      if (custProj) {
        setSelectedProjectKey(custProj.value);

        const projAsset = assetOptions.find(
          (a) => isMatch(a.projectId, custProj.id) || isMatch(a.projectId, custProj.value)
        );
        if (projAsset) {
          setSelectedDeviceKey(projAsset.value);
          if (projAsset.serial) {
            setSerial(projAsset.serial);
          }
        }
      }
    }
  };

  const normalizeEmailWithDomain = (emailInput: string): string => {
    const trimmed = emailInput.trim();
    if (!trimmed) return "";
    if (trimmed.includes("@")) return trimmed;

    const foundCust = customerOptions.find((c) => c.value === selectedCustomerKey);
    let targetDomain = "ctin.vn";
    if (foundCust?.email && foundCust.email.includes("@")) {
      targetDomain = foundCust.email.split("@")[1].trim();
    }
    return `${trimmed}@${targetDomain}`;
  };

  const handleSenderEmailChange = (val: string) => {
    setSenderEmail(val);
    if (val && val.includes("@")) {
      mapFromEmail(val);
    }
  };

  const handleSenderEmailBlur = () => {
    if (senderEmail) {
      const normalized = normalizeEmailWithDomain(senderEmail);
      setSenderEmail(normalized);
      mapFromEmail(normalized);
    }
  };

  const handleSenderPhoneChange = (val: string) => {
    setSenderPhone(val);
    mapFromPhone(val);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    const finalEmail = normalizeEmailWithDomain(senderEmail);
    if (finalEmail !== senderEmail) {
      setSenderEmail(finalEmail);
    }

    if (!senderName.trim()) { setErrorMsg("Vui lòng nhập Họ tên người gửi."); return; }
    if (!finalEmail || !finalEmail.includes("@")) { setErrorMsg("Vui lòng nhập Email người gửi hợp lệ."); return; }
    if (!subject.trim()) { setErrorMsg("Vui lòng nhập Tiêu đề yêu cầu."); return; }
    if (!content.trim()) { setErrorMsg("Vui lòng nhập Nội dung chi tiết."); return; }

    const payload: IQuickIntakePayload = {
      source,
      senderName: senderName.trim(),
      senderEmail: finalEmail,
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
        console.error("[IntakeSubmissionForm] Error checking duplicate:", err);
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
      setErrorMsg(err instanceof Error ? err.message : "Tạo yêu cầu thất bại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmDuplicateSubmit = async () => {
    if (pendingPayload) {
      setIsDuplicateConfirmOpen(false);
      await executeSubmit(pendingPayload);
    }
  };

  return {
    source, setSource,
    senderName, setSenderName,
    senderEmail, setSenderEmail: handleSenderEmailChange, handleSenderEmailBlur,
    senderPhone, setSenderPhone: handleSenderPhoneChange,
    subject, setSubject,
    content, setContent,
    sourceReferenceUrl, setSourceReferenceUrl,
    sourceMessageId, setSourceMessageId,
    note, setNote,
    attachments, setAttachments,
    selectedCustomerKey, setSelectedCustomerKey: handleCustomerChange,
    customerOptions,
    selectedProjectKey, setSelectedProjectKey,
    projectOptions,
    serial, setSerial,
    selectedDeviceKey, setSelectedDeviceKey,
    assetOptions,
    previewImage, setPreviewImage,
    isSubmitting,
    errorMsg, setErrorMsg,
    isDuplicateConfirmOpen, setIsDuplicateConfirmOpen,
    pendingPayload, executeSubmit,
    handleSubmit,
    confirmDuplicateSubmit,
  };
}
