import * as React from "react";
import { toSupportDataAccessMessage, type TicketSource } from "@features/supportCore";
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
  const [allProjectOptions, setAllProjectOptions] = React.useState<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]>([]);
  const [assetOptions, setAssetOptions] = React.useState<{ value: string; label: string; serial?: string; name?: string; code?: string; projectId?: string | number }[]>([]);

  const [existingAttachments, setExistingAttachments] = React.useState<readonly IIntakeAttachment[]>([]);
  const [deletedAttachmentNames, setDeletedAttachmentNames] = React.useState<string[]>([]);
  const [newAttachments, setNewAttachments] = React.useState<{ fileName: string; fileUrl: string; isImage?: boolean; file?: File }[]>([]);
  const [previewImage, setPreviewImage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();
  const [initialMappingDone, setInitialMappingDone] = React.useState(false);

  const lastItemIdRef = React.useRef<number | undefined>(undefined);
  const lastAutoNameRef = React.useRef<string>("");
  const catalogRepoRef = React.useRef<CatalogLookupRepository | undefined>(undefined);
  const selectedProjectKeyRef = React.useRef("");

  const isMatch = (a?: string | number, b?: string | number): boolean => {
    if (a === undefined || a === null || b === undefined || b === null) return false;
    return String(a).toLowerCase().trim() === String(b).toLowerCase().trim();
  };

  const matchesLookupReference = (
    option: { value?: string | number; label?: string; code?: string; name?: string; id?: string | number },
    reference?: string | number,
  ): boolean => [option.id, option.value, option.code, option.name, option.label]
    .some((candidate) => isMatch(candidate, reference));

  const isProjectForCustomer = (
    project: { customerId?: string | number; customerCode?: string; customerName?: string },
    customer?: { id?: string | number; value?: string | number; label?: string; code?: string; name?: string },
  ): boolean => Boolean(customer) && (
    [project.customerId, project.customerCode, project.customerName].some((projectReference) =>
      [customer?.id, customer?.value, customer?.code, customer?.name, customer?.label]
        .some((customerReference) => isMatch(projectReference, customerReference)))
  );

  const selectedCustomerOption = React.useMemo(
    () => customerOptions.find((customer) => matchesLookupReference(customer, selectedCustomerKey)),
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
      }).catch(err => console.error("[IntakeEditForm] Load options error:", err));
      setAssetOptions([]);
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
        lastAutoNameRef.current = item.senderName || "";
      }
    }
  }, [isOpen, item]);

  React.useEffect(() => {
    if (isOpen && item && !initialMappingDone && customerOptions.length > 0 && allProjectOptions.length > 0) {
      setInitialMappingDone(true);
      
      const customerReference = item.suggestedCustomerRawId && item.suggestedCustomerRawId > 0
        ? item.suggestedCustomerRawId
        : item.suggestedCustomerId;
      let custKey = customerReference !== undefined && customerReference !== null ? String(customerReference) : "";
      let foundCust: typeof customerOptions[number] | undefined;
      if (custKey) {
        foundCust = customerOptions.find((c) => matchesLookupReference(c, customerReference));
        if (foundCust) custKey = foundCust.value;
      }

      const projectReference = item.suggestedProjectRawId && item.suggestedProjectRawId > 0
        ? item.suggestedProjectRawId
        : item.suggestedProjectId;
      let projKey = projectReference !== undefined && projectReference !== null ? String(projectReference) : "";
      if (projKey) {
        const foundProj = allProjectOptions.find((p) => matchesLookupReference(p, projectReference));
        if (foundProj && foundCust && isProjectForCustomer(foundProj, foundCust)) {
          projKey = foundProj.value;
        } else {
          projKey = "";
        }
      }

      setSelectedCustomerKey(custKey);
      setSelectedProjectKey(projKey);

      if (custKey && (!item.senderPhone || !item.senderPhone.trim())) {
        const foundCust = customerOptions.find((c) => matchesLookupReference(c, custKey));
        if (foundCust && foundCust.phone) {
          setSenderPhone(foundCust.phone);
        }
      }
    }
  }, [isOpen, item, customerOptions, allProjectOptions, initialMappingDone]);

  const handleCustomerChange = (custKey: string) => {
    setSelectedCustomerKey(custKey);
    setSelectedProjectKey("");
    setSelectedDeviceKey("");
    setSerial("");
    setAssetOptions([]);
    if (!custKey) return;

    const foundCust = customerOptions.find((c) => matchesLookupReference(c, custKey));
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
    const selectedProject = projectOptions.find(
      (project) => matchesLookupReference(project, selectedProjectKey),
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
  }, [projectOptions, selectedProjectKey]);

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
      setSelectedCustomerKey(matchedCust.value);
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
    if (!item) return;
    setErrorMsg(undefined);
    const submittedAt = Date.now();

    const finalEmail = normalizeEmailWithDomain(senderEmail);
    if (finalEmail !== senderEmail) {
      setSenderEmail(finalEmail);
    }

    if (!senderName.trim()) {
      console.warn(JSON.stringify({ event: "TSS_INTAKE_SUPPLEMENT_VALIDATION_FAILED", intakeId: item.id, reason: "sender_name_required" }));
      setErrorMsg("Vui lòng nhập Họ tên người gửi.");
      return;
    }
    if (!finalEmail || !finalEmail.includes("@")) {
      console.warn(JSON.stringify({ event: "TSS_INTAKE_SUPPLEMENT_VALIDATION_FAILED", intakeId: item.id, reason: "sender_email_invalid" }));
      setErrorMsg("Vui lòng nhập Email người gửi hợp lệ.");
      return;
    }
    if (!subject.trim()) {
      console.warn(JSON.stringify({ event: "TSS_INTAKE_SUPPLEMENT_VALIDATION_FAILED", intakeId: item.id, reason: "subject_required" }));
      setErrorMsg("Vui lòng nhập Tiêu đề yêu cầu.");
      return;
    }
    if (!content.trim()) {
      console.warn(JSON.stringify({ event: "TSS_INTAKE_SUPPLEMENT_VALIDATION_FAILED", intakeId: item.id, reason: "content_required" }));
      setErrorMsg("Vui lòng nhập Nội dung chi tiết.");
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedCustomerOption = customerOptions.find(
        (customer) => matchesLookupReference(customer, selectedCustomerKey),
      );
      const selectedProjectOption = projectOptions.find(
        (project) => matchesLookupReference(project, selectedProjectKey),
      );
      if (selectedProjectKey && !selectedProjectOption) {
        console.warn(JSON.stringify({ event: "TSS_INTAKE_SUPPLEMENT_VALIDATION_FAILED", intakeId: item.id, reason: "project_not_in_selected_customer" }));
        setErrorMsg("Dự án không thuộc Khách hàng đã chọn. Vui lòng chọn lại.");
        return;
      }
      const selectedSerialOption = assetOptions.find(
        (asset) => isMatch(asset.value, selectedDeviceKey) && isMatch(asset.serial, serial),
      ) || assetOptions.find((asset) => isMatch(asset.serial, serial));
      const suggestedCustomerRawId = Number(selectedCustomerOption?.id);
      const suggestedProjectRawId = Number(selectedProjectOption?.id);
      const suggestedSerialRawId = Number(selectedSerialOption?.value);
      const updatePayload: IIntakeUpdatePayload = {
        intakeId: item.id,
        source,
        senderName: senderName.trim(),
        senderEmail: finalEmail,
        senderPhone: senderPhone.trim() || undefined,
        subject: subject.trim(),
        content: content.trim(),
        sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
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
        deletedAttachmentNames,
        attachments: newAttachments,
      };
      const normalizedSerial = updatePayload.suggestedSerial || "";
      console.info(JSON.stringify({
        event: "TSS_INTAKE_SUPPLEMENT_SUBMIT",
        intakeId: item.id,
        selectedCustomerKey: updatePayload.suggestedCustomerId || null,
        selectedProjectKey: updatePayload.suggestedProjectId || null,
        selectedDeviceKey: updatePayload.suggestedDeviceId || null,
        lookupIds: {
          customerId: updatePayload.suggestedCustomerRawId || null,
          projectId: updatePayload.suggestedProjectRawId || null,
          deviceId: Number.isSafeInteger(Number(updatePayload.suggestedDeviceId)) ? Number(updatePayload.suggestedDeviceId) : null,
          serialId: updatePayload.suggestedSerialRawId || null,
        },
        serial: {
          provided: Boolean(normalizedSerial),
          length: normalizedSerial.length,
          isNumeric: Boolean(normalizedSerial) && Number.isFinite(Number(normalizedSerial)),
        },
        attachmentCount: updatePayload.attachments?.length || 0,
        deletedAttachmentCount: updatePayload.deletedAttachmentNames?.length || 0,
      }));
      await onUpdate(updatePayload);
      console.info(JSON.stringify({
        event: "TSS_INTAKE_SUPPLEMENT_SUBMIT_SUCCEEDED",
        intakeId: item.id,
        durationMs: Date.now() - submittedAt,
      }));
      onClose();
    } catch (err) {
      console.error(JSON.stringify({
        event: "TSS_INTAKE_SUPPLEMENT_SUBMIT_FAILED",
        intakeId: item.id,
        durationMs: Date.now() - submittedAt,
        errorName: err instanceof Error ? err.name : "UnknownError",
        errorMessage: err instanceof Error ? err.message : String(err),
      }));
      setErrorMsg(toSupportDataAccessMessage(err, "Cập nhật yêu cầu thất bại.", "Yêu cầu tiếp nhận"));
    } finally {
      setIsSubmitting(false);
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
    note, setNote,
    selectedCustomerKey, setSelectedCustomerKey: handleCustomerChange,
    customerOptions,
    selectedProjectKey, setSelectedProjectKey: handleProjectChange,
    projectOptions,
    serial, setSerial,
    selectedDeviceKey, setSelectedDeviceKey, handleDeviceChange,
    assetOptions,
    loadProjectDeviceOptions,
    existingAttachments, setExistingAttachments,
    deletedAttachmentNames, setDeletedAttachmentNames,
    newAttachments, setNewAttachments,
    previewImage, setPreviewImage,
    isSubmitting,
    errorMsg, setErrorMsg,
    handleSubmit,
  };
}
