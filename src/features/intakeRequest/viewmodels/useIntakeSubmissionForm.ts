import * as React from "react";
import { toSupportDataAccessMessage, type TicketSource } from "@features/supportCore";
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
  const [allProjectOptions, setAllProjectOptions] = React.useState<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]>([]);
  const [assetOptions, setAssetOptions] = React.useState<{ value: string; label: string; serial?: string; name?: string; code?: string; projectId?: string | number }[]>([]);

  const [previewImage, setPreviewImage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();
  const [isDuplicateConfirmOpen, setIsDuplicateConfirmOpen] = React.useState(false);
  const [pendingPayload, setPendingPayload] = React.useState<IQuickIntakePayload | null>(null);

  const lastAutoNameRef = React.useRef<string>("");
  const catalogRepoRef = React.useRef<CatalogLookupRepository | undefined>(undefined);
  const selectedProjectKeyRef = React.useRef("");

  const isMatch = (a?: string | number, b?: string | number): boolean => {
    if (a === undefined || a === null || b === undefined || b === null) return false;
    return String(a).toLowerCase().trim() === String(b).toLowerCase().trim();
  };

  const isProjectForCustomer = (
    project: { customerId?: string | number; customerCode?: string; customerName?: string },
    customer?: { id?: string | number; code?: string; name?: string },
  ): boolean => Boolean(customer) && (
    isMatch(project.customerId, customer?.id)
    || isMatch(project.customerCode, customer?.code)
    || isMatch(project.customerName, customer?.name)
  );

  const selectedCustomerOption = React.useMemo(
    () => customerOptions.find(
      (customer) => customer.value === selectedCustomerKey || isMatch(customer.id, selectedCustomerKey),
    ),
    [customerOptions, selectedCustomerKey],
  );

  const projectOptions = React.useMemo(
    () => selectedCustomerOption
      ? allProjectOptions.filter((project) => isProjectForCustomer(project, selectedCustomerOption))
      : [],
    [allProjectOptions, selectedCustomerOption],
  );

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
    selectedProjectKeyRef.current = selectedProjectKey;
  }, [selectedProjectKey]);

  React.useEffect(() => {
    let isMounted = true;
    if (isOpen) {
      const catalogRepo = new CatalogLookupRepository(context as any);
      catalogRepoRef.current = catalogRepo;
      Promise.all([
        catalogRepo.getCustomerOptions(),
        catalogRepo.getProjectOptions(),
      ]).then(([cOpts, pOpts]) => {
        if (!isMounted) return;
        setCustomerOptions(cOpts as any[]);
        setAllProjectOptions(pOpts as any[]);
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
      setAssetOptions([]);
      setErrorMsg(undefined);
      lastAutoNameRef.current = "";
    }
    return () => { isMounted = false; };
  }, [isOpen, context]);

  const handleCustomerChange = (custKey: string) => {
    setSelectedCustomerKey(custKey);
    setSelectedProjectKey("");
    setSelectedDeviceKey("");
    setSerial("");
    setAssetOptions([]);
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

  const handleProjectChange = (projectKey: string) => {
    setSelectedProjectKey(projectKey);
    setSelectedDeviceKey("");
    setSerial("");
    setAssetOptions([]);
  };

  const loadProjectDeviceOptions = React.useCallback(async (keyword: string, nextLink?: string) => {
    const requestedProjectKey = selectedProjectKey;
    const selectedProject = allProjectOptions.find(
      (project) => project.value === selectedProjectKey || isMatch(project.id, selectedProjectKey),
    );
    const projectId = Number(selectedProject?.id);
    const catalogRepo = catalogRepoRef.current;
    if (!catalogRepo || !Number.isInteger(projectId) || projectId <= 0) {
      return { options: [] as { value: string; label: string; serial?: string; subtitle?: string }[] };
    }

    const page = await catalogRepo.getProjectDeviceOptions(projectId, keyword, nextLink);
    if (selectedProjectKeyRef.current !== requestedProjectKey) {
      return { options: [] as { value: string; label: string; serial?: string; subtitle?: string }[] };
    }
    setAssetOptions((current) => {
      const byId = new Map(current.map((option) => [option.value, option]));
      page.options.forEach((option) => byId.set(option.value, option));
      return Array.from(byId.values());
    });
    return page;
  }, [allProjectOptions, selectedProjectKey]);

  const handleDeviceChange = React.useCallback((deviceKey: string, deviceSerial?: string) => {
    setSelectedDeviceKey(deviceKey);
    setSerial(deviceSerial || "");
  }, []);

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
      handleCustomerChange(matchedCust.value);
      if (matchedCust.phone && !senderPhone) {
        setSenderPhone(matchedCust.phone);
      }
      const cName = matchedCust.name || matchedCust.label;
      if (!senderName || senderName === lastAutoNameRef.current) {
        setSenderName(cName);
        lastAutoNameRef.current = cName;
      }

      // Auto-map project belonging to matched customer
      const custProj = allProjectOptions.find((project) => isProjectForCustomer(project, matchedCust));
      if (custProj) {
        handleProjectChange(custProj.value);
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
      handleCustomerChange(matchedCust.value);
      if (matchedCust.email && (!senderEmail || !senderEmail.includes("@"))) {
        setSenderEmail(matchedCust.email);
      }
      const cName = matchedCust.name || matchedCust.label;
      if (!senderName || senderName === lastAutoNameRef.current) {
        setSenderName(cName);
        lastAutoNameRef.current = cName;
      }

      const custProj = allProjectOptions.find((project) => isProjectForCustomer(project, matchedCust));
      if (custProj) {
        handleProjectChange(custProj.value);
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

    const selectedProjectOption = allProjectOptions.find(
      (project) => project.value === selectedProjectKey || isMatch(project.id, selectedProjectKey),
    );
    if (selectedProjectKey && !selectedProjectOption) {
      setErrorMsg("Dự án đã chọn không còn hợp lệ. Vui lòng chọn lại dự án.");
      return;
    }
    if (selectedProjectOption && !isProjectForCustomer(selectedProjectOption, selectedCustomerOption)) {
      setErrorMsg("Dự án đã chọn không thuộc khách hàng đã chọn. Vui lòng chọn lại dự án.");
      return;
    }
    const selectedSerialOption = assetOptions.find((asset) => isMatch(asset.serial, serial));
    const suggestedCustomerRawId = Number(selectedCustomerOption?.id);
    const suggestedProjectRawId = Number(selectedProjectOption?.id);
    const suggestedSerialRawId = Number(selectedSerialOption?.value);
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
      suggestedCustomerRawId: Number.isSafeInteger(suggestedCustomerRawId) && suggestedCustomerRawId > 0
        ? suggestedCustomerRawId
        : undefined,
      suggestedProjectRawId: Number.isSafeInteger(suggestedProjectRawId) && suggestedProjectRawId > 0
        ? suggestedProjectRawId
        : undefined,
      suggestedSerial: serial.trim() || undefined,
      suggestedSerialRawId: Number.isSafeInteger(suggestedSerialRawId) && suggestedSerialRawId > 0
        ? suggestedSerialRawId
        : undefined,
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
      setErrorMsg(toSupportDataAccessMessage(err, "Tạo yêu cầu thất bại.", "Yêu cầu tiếp nhận"));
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
    selectedProjectKey, setSelectedProjectKey: handleProjectChange,
    projectOptions,
    serial, setSerial,
    selectedDeviceKey, setSelectedDeviceKey,
    assetOptions,
    loadProjectDeviceOptions,
    handleDeviceChange,
    previewImage, setPreviewImage,
    isSubmitting,
    errorMsg, setErrorMsg,
    isDuplicateConfirmOpen, setIsDuplicateConfirmOpen,
    pendingPayload, executeSubmit,
    handleSubmit,
    confirmDuplicateSubmit,
  };
}
