import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type { IIntakeUpdatePayload, IIntakeRequest, IIntakeAttachment } from "../../models/IIntakeRequest";
import styles from "./IntakeEditModal.module.scss";
import FeatureDropdownField2 from "@features/supportCatalog/components/FeatureDropdownField2";


import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

export interface IIntakeEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  context?: WebPartContext;
  item?: IIntakeRequest;
  onUpdate(payload: IIntakeUpdatePayload): Promise<void>;
}

const SOURCE_OPTIONS: IDropdownOption[] = [
  { value: "Hotline", label: "Cuộc gọi hotline" },
  { value: "Email", label: "Email" },
];

export const IntakeEditModal: React.FC<IIntakeEditModalProps> = ({
  isOpen,
  onClose,
  context,
  item,
  onUpdate,
}) => {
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
  const [isDragging, setIsDragging] = React.useState(false);
  const lastDerivedNameRef = React.useRef("");

  const tryAutoMapCustomer = (emailVal: string, phoneVal: string): boolean => {
    let foundCust = customerOptions.find((c) => {
      let emailMatch = false;
      let phoneMatch = false;

      if (emailVal && c.email && emailVal.toLowerCase().trim() === c.email.toLowerCase().trim()) {
        emailMatch = true;
      }

      if (phoneVal && c.phone) {
        const cleanPhone1 = phoneVal.replace(/\D/g, "");
        const cleanPhone2 = c.phone.replace(/\D/g, "");
        if (cleanPhone1 && cleanPhone2 && cleanPhone1.length >= 8 && cleanPhone2.length >= 8) {
          const lenToCompare = Math.min(cleanPhone1.length, cleanPhone2.length, 9);
          if (cleanPhone1.slice(-lenToCompare) === cleanPhone2.slice(-lenToCompare)) {
            phoneMatch = true;
          }
        }
      }

      return emailMatch || phoneMatch;
    });

    if (!foundCust && emailVal && emailVal.includes("@")) {
      foundCust = customerOptions.find((c) => {
        if (c.email && c.email.includes("@")) {
          const domain1 = emailVal.split("@")[1].toLowerCase().trim();
          const domain2 = c.email.split("@")[1].toLowerCase().trim();
          const publicDomains = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com"];
          if (domain1 === domain2 && !publicDomains.includes(domain1)) {
            return true;
          }
        }
        return false;
      });
    }

    if (foundCust) {
      if (foundCust.value !== selectedCustomerKey) {
        setSelectedCustomerKey(foundCust.value);
        if (foundCust.email && (!emailVal || !emailVal.trim())) setSenderEmail(foundCust.email);
        if (foundCust.phone && (!phoneVal || !phoneVal.trim())) setSenderPhone(foundCust.phone);
        
        const custName = foundCust.name || foundCust.label;
        if (custName && (!senderName.trim() || senderName === lastDerivedNameRef.current)) {
          setSenderName(custName);
          lastDerivedNameRef.current = custName;
        }
        
        const matched = getMatchedProjectsForCustomer(foundCust, foundCust.value);
        if (matched.length === 1) {
          setSelectedProjectKey(matched[0].value);
        } else {
          const isCurrentInMatched = matched.some((p) => isMatch(p.value, selectedProjectKey));
          if (!isCurrentInMatched) {
            setSelectedProjectKey("");
          }
        }
      }
      return true;
    }
    return false;
  };

  const handleEmailChange = (val: string) => {
    setSenderEmail(val);
    const trimmed = val.trim();
    if (trimmed.includes("@")) {
      const isMapped = tryAutoMapCustomer(trimmed, senderPhone);
      if (!isMapped) {
        const emailPrefix = trimmed.split("@")[0].trim();
        if (emailPrefix && (!senderName.trim() || senderName === lastDerivedNameRef.current)) {
          setSenderName(emailPrefix);
          lastDerivedNameRef.current = emailPrefix;
        }
      }
    }
  };

  const handlePhoneChange = (val: string) => {
    setSenderPhone(val);
    tryAutoMapCustomer(senderEmail, val.trim());
  };

  const handleSerialChange = (val: string) => {
    setSerial(val);
    const trimmed = val.trim();
    if (!trimmed) return;

    const foundAsset = assetOptions.find((a) => {
      if (!a.serial) return false;
      return a.serial.toLowerCase().trim() === trimmed.toLowerCase();
    });

    if (foundAsset && foundAsset.projectId) {
      const projIdStr = String(foundAsset.projectId);
      const foundProj = projectOptions.find(
        (p) =>
          isMatch(p.value, projIdStr) ||
          isMatch(p.code, projIdStr) ||
          isMatch(p.id, projIdStr)
      );

      if (foundProj) {
        if (foundProj.value !== selectedProjectKey) {
          setSelectedProjectKey(foundProj.value);
        }

        const custCode = foundProj.customerCode || (foundProj.customerId ? String(foundProj.customerId) : "");
        if (custCode) {
          const foundCust = customerOptions.find(
            (c) =>
              isMatch(c.value, custCode) ||
              isMatch(c.code, custCode) ||
              isMatch(c.id, custCode)
          );
          if (foundCust && foundCust.value !== selectedCustomerKey) {
            setSelectedCustomerKey(foundCust.value);
            if (foundCust.email && !senderEmail.trim()) setSenderEmail(foundCust.email);
            if (foundCust.phone && !senderPhone.trim()) setSenderPhone(foundCust.phone);
          }
        }
      }
      setSelectedDeviceKey(foundAsset.value);
    } else {
      setSelectedDeviceKey("");
    }
  };

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>();

  const [previewImage, setPreviewImage] = React.useState<string | null>(null);

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
  const ALLOWED_EXTENSIONS = /\.(png|jpe?g|gif|webp|svg|pdf|doc|docx|xls|xlsx|txt|zip|rar)$/i;

  const lastItemIdRef = React.useRef<string | number | undefined>(undefined);

  const [initialMappingDone, setInitialMappingDone] = React.useState(false);

  React.useEffect(() => {
    if (isOpen) {
      const lookupRepo = new CatalogLookupRepository(context);
      lookupRepo
        .getCustomerOptions()
        .then((opts) => {
          if (opts) setCustomerOptions(opts);
        })
        .catch(() => {});

      lookupRepo
        .getProjectOptions()
        .then((opts) => {
          if (opts) setProjectOptions(opts);
        })
        .catch(() => {});

      lookupRepo
        .getAssetOptions()
        .then((opts) => {
          if (opts) setAssetOptions(opts);
        })
        .catch(() => {});
    }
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

      // If no suggested project but we have a serial, try to map from serial
      if (!projKey && item.suggestedSerial) {
        const foundAsset = assetOptions.find((a) => {
          if (!a.serial) return false;
          return a.serial.toLowerCase().trim() === item.suggestedSerial!.toLowerCase().trim();
        });
        if (foundAsset && foundAsset.projectId) {
          const projIdStr = String(foundAsset.projectId);
          const foundProj = projectOptions.find((p) => isMatch(p.value, projIdStr) || isMatch(p.code, projIdStr));
          if (foundProj) {
            projKey = foundProj.value;
            if (!custKey) {
              const cCode = foundProj.customerCode || (foundProj.customerId ? String(foundProj.customerId) : "");
              if (cCode) {
                const foundCust = customerOptions.find((c) => isMatch(c.value, cCode) || isMatch(c.code, cCode) || isMatch(c.id, cCode));
                if (foundCust) custKey = foundCust.value;
              }
            }
          }
        }
      }

      // If no customer yet, but we have email or phone, try auto map
      if (!custKey && (item.senderEmail || item.senderPhone)) {
        const emailVal = item.senderEmail || "";
        const phoneVal = item.senderPhone || "";
        let foundCust = customerOptions.find((c) => {
          let emailMatch = false;
          let phoneMatch = false;
          let nameMatch = false;
          
          if (emailVal && c.email && emailVal.toLowerCase().trim() === c.email.toLowerCase().trim()) emailMatch = true;
          if (item.senderName && c.name && item.senderName.toLowerCase().trim() === c.name.toLowerCase().trim()) nameMatch = true;
          if (phoneVal && c.phone) {
            const cleanPhone1 = phoneVal.replace(/\D/g, "");
            const cleanPhone2 = c.phone.replace(/\D/g, "");
            if (cleanPhone1 && cleanPhone2 && cleanPhone1.length >= 8 && cleanPhone2.length >= 8) {
              const len = Math.min(cleanPhone1.length, cleanPhone2.length, 9);
              if (cleanPhone1.slice(-len) === cleanPhone2.slice(-len)) phoneMatch = true;
            }
          }
          return emailMatch || phoneMatch || nameMatch;
        });

        if (!foundCust && emailVal && emailVal.includes("@")) {
          foundCust = customerOptions.find((c) => {
            if (c.email && c.email.includes("@")) {
              const domain1 = emailVal.split("@")[1].toLowerCase().trim();
              const domain2 = c.email.split("@")[1].toLowerCase().trim();
              const publicDomains = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com"];
              if (domain1 === domain2 && !publicDomains.includes(domain1)) return true;
            }
            return false;
          });
        }

        if (foundCust) {
          custKey = foundCust.value;
          if (!projKey) {
            const matched = getMatchedProjectsForCustomer(foundCust, foundCust.value);
            if (matched.length === 1) projKey = matched[0].value;
          }
        }
      }

      setSelectedCustomerKey(custKey);
      setSelectedProjectKey(projKey);
    }
  }, [isOpen, item, customerOptions, projectOptions, assetOptions, initialMappingDone]);

  const isMatch = (a?: string | number, b?: string | number): boolean => {
    if (a === undefined || a === null || b === undefined || b === null) return false;
    const strA = String(a).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const strB = String(b).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!strA || !strB) return false;
    return strA === strB;
  };

  const getMatchedProjectsForCustomer = (cust: any, valKey?: string) => {
    if (!cust && !valKey) return [];
    const prefix = valKey && valKey.includes("-") ? valKey.split("-")[0].trim() : undefined;
    const searchKeys = [
      cust?.value,
      cust?.code,
      cust?.name,
      cust?.label,
      cust?.id,
      valKey,
      prefix,
    ].filter((v) => v !== undefined && v !== null && String(v).trim() !== "");

    return projectOptions.filter((p) => {
      const projKeys = [p.customerId, p.customerCode, p.customerName].filter(
        (v) => v !== undefined && v !== null && String(v).trim() !== ""
      );
      return searchKeys.some((sKey) => projKeys.some((pKey) => isMatch(pKey, sKey)));
    });
  };

  const filteredProjectOptions = React.useMemo(() => {
    if (!selectedCustomerKey) return projectOptions;
    const cust = customerOptions.find(
      (c) =>
        isMatch(c.value, selectedCustomerKey) ||
        isMatch(c.code, selectedCustomerKey) ||
        isMatch(c.name, selectedCustomerKey) ||
        isMatch(c.label, selectedCustomerKey) ||
        isMatch(c.id, selectedCustomerKey)
    );

    const matched = getMatchedProjectsForCustomer(cust, selectedCustomerKey);
    return matched;
  }, [selectedCustomerKey, customerOptions, projectOptions]);

  const filteredAssetOptions = React.useMemo(() => {
    let opts = assetOptions;
    if (selectedProjectKey) {
      const foundProj = projectOptions.find(p => p.value === selectedProjectKey);
      if (foundProj && foundProj.id) {
        opts = opts.filter(a => String(a.projectId) === String(foundProj.id));
      }
    } else if (selectedCustomerKey) {
      const customerProjectIds = filteredProjectOptions.map(p => String(p.id));
      opts = opts.filter(a => a.projectId && customerProjectIds.includes(String(a.projectId)));
    }
    return opts;
  }, [selectedProjectKey, selectedCustomerKey, assetOptions, projectOptions, filteredProjectOptions]);

  const filteredSerialOptions = React.useMemo(() => {
    let opts = assetOptions.filter(a => a.serial);
    if (selectedProjectKey) {
       const foundProj = projectOptions.find(p => p.value === selectedProjectKey);
       if (foundProj && foundProj.id) {
           opts = opts.filter(a => String(a.projectId) === String(foundProj.id));
       }
    } else if (selectedCustomerKey) {
       const customerProjectIds = filteredProjectOptions.map(p => String(p.id));
       opts = opts.filter(a => a.projectId && customerProjectIds.includes(String(a.projectId)));
    }
    return opts.map(a => ({ value: a.serial!, label: a.serial! }));
  }, [selectedProjectKey, selectedCustomerKey, assetOptions, projectOptions, filteredProjectOptions]);

  const handleCustomerSelect = (val: string) => {
    setSelectedCustomerKey(val);
    const foundCust = customerOptions.find(
      (c) =>
        isMatch(c.value, val) ||
        isMatch(c.code, val) ||
        isMatch(c.name, val) ||
        isMatch(c.label, val) ||
        isMatch(c.id, val)
    );
    if (foundCust) {
      if (foundCust.email && !senderEmail.trim()) setSenderEmail(foundCust.email);
      if (foundCust.phone && !senderPhone.trim()) setSenderPhone(foundCust.phone);
    }

    const matched = getMatchedProjectsForCustomer(foundCust, val);

    if (matched.length === 1) {
      setSelectedProjectKey(matched[0].value);
    } else {
      const isCurrentInMatched = matched.some((p) => isMatch(p.value, selectedProjectKey));
      if (!val || !isCurrentInMatched) {
        setSelectedProjectKey("");
      }
    }
  };

  const handleProjectSelect = (val: string) => {
    setSelectedProjectKey(val);
    const foundProj = projectOptions.find(
      (p) => isMatch(p.value, val) || isMatch(p.code, val) || isMatch(p.name, val) || isMatch(p.label, val)
    );
    if (foundProj) {
      const matchedCust = customerOptions.find((c) => {
        return (
          isMatch(c.id, foundProj.customerId) ||
          isMatch(c.code, foundProj.customerCode) ||
          isMatch(c.value, foundProj.customerCode) ||
          isMatch(c.name, foundProj.customerName) ||
          isMatch(c.label, foundProj.customerName)
        );
      });
      if (matchedCust) {
        setSelectedCustomerKey(matchedCust.value);
        if (matchedCust.email && !senderEmail.trim()) setSenderEmail(matchedCust.email);
        if (matchedCust.phone && !senderPhone.trim()) setSenderPhone(matchedCust.phone);
      } else if (foundProj.customerCode || foundProj.customerName) {
        setSelectedCustomerKey(foundProj.customerCode || foundProj.customerName || "");
      }
    }
    const isCurrentDeviceInProj = assetOptions.find((a) => {
      if (!isMatch(a.value, selectedDeviceKey)) return false;
      if (!foundProj) return false;
      return String(a.projectId) === String(foundProj.id);
    });
    if (!val || !isCurrentDeviceInProj) {
      setSelectedDeviceKey("");
    }
  };

  const handleDeviceSelect = (val: string) => {
    setSelectedDeviceKey(val);
    const foundDevice = assetOptions.find((a) => isMatch(a.value, val));
    if (foundDevice) {
      if (foundDevice.serial) {
        setSerial(foundDevice.serial);
      }
      if (foundDevice.projectId) {
        const projIdStr = String(foundDevice.projectId);
        const foundProj = projectOptions.find(
          (p) =>
            isMatch(p.value, projIdStr) ||
            isMatch(p.code, projIdStr) ||
            isMatch(p.id, projIdStr)
        );
        if (foundProj && foundProj.value !== selectedProjectKey) {
          setSelectedProjectKey(foundProj.value);
          const custCode = foundProj.customerCode || (foundProj.customerId ? String(foundProj.customerId) : "");
          if (custCode) {
            const foundCust = customerOptions.find(
              (c) =>
                isMatch(c.value, custCode) ||
                isMatch(c.code, custCode) ||
                isMatch(c.id, custCode)
            );
            if (foundCust && foundCust.value !== selectedCustomerKey) {
              setSelectedCustomerKey(foundCust.value);
            }
          }
        }
      }
    }
  };

  const handleProcessFiles = (files: File[]) => {
    const validFiles: { fileName: string; fileUrl: string; isImage?: boolean; file?: File }[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE_SIZE_BYTES) {
        setErrorMsg(`Tệp "${f.name}" vượt quá dung lượng tối đa cho phép (10MB).`);
        return;
      }
      if (!ALLOWED_EXTENSIONS.test(f.name)) {
        setErrorMsg(`Tệp "${f.name}" không đúng định dạng cho phép (Hình ảnh, PDF, Word, Excel, TXT, ZIP, RAR).`);
        return;
      }
      const isImg = f.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name);
      validFiles.push({
        fileName: f.name,
        fileUrl: URL.createObjectURL(f),
        isImage: isImg,
        file: f,
      });
    }
    setErrorMsg(undefined);
    setNewAttachments((prev) => [...prev, ...validFiles]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleProcessFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleRemoveExistingAttachment = (attName: string) => {
    setExistingAttachments((prev) => prev.filter((a) => a.fileName !== attName));
    setDeletedAttachmentNames((prev) => [...prev, attName]);
  };

  const handleRemoveNewAttachment = (index: number) => {
    setNewAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!item) return;
    setErrorMsg(undefined);

    if (!senderName.trim()) {
      setErrorMsg("Vui lòng nhập Họ tên người gửi.");
      return;
    }
    if (senderName.trim().length > 100) {
      setErrorMsg("Họ tên người gửi không được vượt quá 100 ký tự.");
      return;
    }
    if (!senderEmail.trim()) {
      setErrorMsg("Vui lòng nhập Email người gửi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setErrorMsg("Email người gửi không đúng định dạng.");
      return;
    }
    const cleanSubject = subject.trim();
    if (!cleanSubject) {
      setErrorMsg("Vui lòng nhập Tiêu đề yêu cầu.");
      return;
    }
    if (cleanSubject.length < 3 || cleanSubject.length > 255) {
      setErrorMsg("Tiêu đề yêu cầu phải có độ dài từ 3 đến 255 ký tự.");
      return;
    }
    const cleanContent = content.trim();
    if (!cleanContent) {
      setErrorMsg("Vui lòng nhập Nội dung ghi nhận.");
      return;
    }
    if (cleanContent.length < 5 || cleanContent.length > 4000) {
      setErrorMsg("Nội dung ghi nhận phải từ 5 đến 4000 ký tự.");
      return;
    }

    setIsSubmitting(true);
    try {
      let mappedCustomerId: string | undefined = undefined;
      if (selectedCustomerKey) {
        const found = customerOptions.find(c => c.value === selectedCustomerKey);
        mappedCustomerId = found && found.id ? String(found.id) : undefined;
      }

      let mappedProjectId: string | undefined = undefined;
      if (selectedProjectKey) {
        const found = projectOptions.find(p => p.value === selectedProjectKey);
        mappedProjectId = found && found.id ? String(found.id) : undefined;
      }

      let mappedSerialId: string | undefined = undefined;
      if (serial.trim()) {
        const found = assetOptions.find(a => a.serial?.toLowerCase().trim() === serial.toLowerCase().trim());
        mappedSerialId = found ? String(found.value) : undefined;
      }

      await onUpdate({
        intakeId: item.id,
        source,
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim() || undefined,
        senderPhone: senderPhone.trim() || undefined,
        suggestedCustomerId: mappedCustomerId,
        suggestedProjectId: mappedProjectId,
        suggestedDeviceId: selectedDeviceKey,
        suggestedSerial: mappedSerialId, // passing numeric ID
        subject: subject.trim(),
        content: content.trim(),
        sourceReferenceUrl: sourceReferenceUrl.trim() || undefined,
        note: note.trim() || undefined,
        attachments: newAttachments.length > 0 ? newAttachments : undefined,
        deletedAttachmentNames: deletedAttachmentNames.length > 0 ? deletedAttachmentNames : undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể cập nhật thông tin.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    setSenderName("");
    setSenderEmail("");
    setSenderPhone("");
    setSelectedCustomerKey("");
    setSelectedProjectKey("");
    setSelectedDeviceKey("");
    setSerial("");
    setSubject("");
    setContent("");
    setNote("");
    setSourceReferenceUrl("");
    setExistingAttachments([]);
    setNewAttachments([]);
    setDeletedAttachmentNames([]);
    setErrorMsg(undefined);
    lastItemIdRef.current = undefined;
    onClose();
  };

  const footer = (
    <div className={styles.modalFooter} style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
      <ActionButton
        iconName="Cancel"
        label="Hủy bỏ"
        variant="ghost"
        onClick={handleCancel}
        disabled={isSubmitting}
      />
      <ActionButton
        iconName="Save"
        label={isSubmitting ? "Đang lưu..." : "Lưu thay đổi"}
        variant="full"
        onClick={() => void handleSubmit()}
        disabled={isSubmitting}
      />
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Bổ sung thông tin Yêu cầu ${item?.requestNumber || ""}`}
      headerIcon="Edit"
      size="large"
      footer={footer}
      closeOnOverlayClick={false}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.formBody}>
        {errorMsg && (
          <div className={styles.alertRow}>
            <InlineAlert type="error" message={errorMsg} />
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px" }}>
          <FeatureDropdownField2
            label="Khách hàng"
            searchable
            allowFreeForm
            value={selectedCustomerKey}
            options={customerOptions}
            onChange={handleCustomerSelect}
            placeholder="Chọn KH..."
          />
          <FeatureDropdownField2
            label="Dự án"
            searchable
            allowFreeForm
            value={selectedProjectKey}
            options={filteredProjectOptions}
            onChange={handleProjectSelect}
            placeholder={!selectedCustomerKey ? "Chọn KH trước..." : "Chọn Dự án..."}
          />
          <FeatureDropdownField2
            label="Thiết bị"
            searchable
            allowFreeForm
            value={selectedDeviceKey}
            options={filteredAssetOptions}
            onChange={handleDeviceSelect}
            placeholder={!selectedProjectKey ? "Chọn DA trước..." : "Chọn Thiết bị..."}
          />
          <FeatureDropdownField2
            label="Số Serial"
            searchable
            allowFreeForm
            value={serial}
            options={filteredSerialOptions}
            onChange={handleSerialChange}
            placeholder="Nhập Serial..."
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px" }}>
          <CustomTextField
            label="Họ và tên người gọi / người gửi"
            value={senderName}
            onChange={(val: string) => setSenderName(val)}
            required
          />
          <CustomTextField
            label="Email người gửi"
            value={senderEmail}
            onChange={(val: string) => handleEmailChange(val)}
            required
          />
          <CustomTextField
            label="Số điện thoại"
            value={senderPhone}
            onChange={(val: string) => handlePhoneChange(val)}
          />
        </div>

        <CustomTextField
          label="Tiêu đề yêu cầu tiếp nhận"
          value={subject}
          onChange={(val: string) => setSubject(val)}
          required
        />

        <Textarea
          label="Nội dung ghi nhận cuộc gọi / tin nhắn"
          value={content}
          onChange={(val: string) => setContent(val)}
          rows={5}
          required
        />

        <Textarea
          label="Ghi chú nội bộ"
          value={note}
          onChange={(val: string) => setNote(val)}
          rows={2}
          placeholder="Thêm thông tin ghi chú nội bộ (nếu có)..."
        />

        {/* Danh sách tệp đính kèm hiện tại của yêu cầu */}
        {existingAttachments.length > 0 && (
          <div style={{ marginTop: "8px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#323130", marginBottom: "6px" }}>
              Tệp đính kèm hiện có ({existingAttachments.length}):
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {existingAttachments.map((att) => (
                <div
                  key={att.id}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "#f3f4f6",
                    border: "1px solid #d1d5db",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    fontSize: "12px",
                    color: "#374151",
                  }}
                >
                  <a
                    href={att.fileUrl || att.imageUrl || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      color: "#374151",
                      textDecoration: "none",
                    }}
                  >
                    <Icon iconName={att.imageUrl ? "FileImage" : "Attach"} style={{ color: "#0078d4" }} />
                    <span style={{ maxWidth: "180px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {att.fileName}
                    </span>
                    <Icon iconName="OpenInNewWindow" style={{ fontSize: "11px", color: "#6b7280" }} />
                  </a>
                  <Icon
                    iconName="Cancel"
                    style={{ cursor: "pointer", color: "#ef4444", fontSize: "12px", marginLeft: "4px" }}
                    title="Xóa tệp đính kèm này"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveExistingAttachment(att.fileName);
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Vùng kéo thả bổ sung tệp đính kèm mới */}
        <div style={{ marginTop: "12px" }}>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#323130", marginBottom: "6px" }}>
            Bổ sung Tệp đính kèm / Ảnh màn hình sự cố
          </label>
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: isDragging ? "#deecf9" : "#f8f9fa",
              border: isDragging ? "2px dashed #0078d4" : "1px dashed #0078d4",
              borderRadius: "8px",
              padding: "16px",
              textAlign: "center",
              cursor: "pointer",
              transition: "all 0.2s ease-in-out",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.docx,.xlsx,.txt,.log,.png,.jpg,.jpeg,.gif,.webp,.zip,.rar"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleProcessFiles(Array.from(e.target.files));
                }
              }}
              style={{ display: "none" }}
            />
            <Icon
              iconName="CloudUpload"
              style={{ fontSize: isDragging ? 32 : 26, color: "#0078d4", marginBottom: "6px" }}
            />
            <div style={{ fontSize: "14px", fontWeight: 600, color: "#323130", marginBottom: "2px" }}>
              {isDragging ? "Thả tập tin/hình ảnh vào đây" : "Kéo thả hoặc Bấm vào đây để bổ sung Tệp / Ảnh sự cố"}
            </div>
            <div style={{ fontSize: "12px", color: "#605e5c" }}>
              Hỗ trợ tệp ảnh (.png, .jpg), tài liệu (.pdf, .docx, .xlsx, .txt, .zip, .rar) - Tối đa 10MB/tệp
            </div>
          </div>

          {/* Danh sách các tệp mới đính kèm thêm */}
          {newAttachments.length > 0 && (
            <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#605e5c" }}>
                Tệp / Hình ảnh bổ sung mới ({newAttachments.length}):
              </span>

              {/* Grid Xem trước Hình ảnh mới */}
              {newAttachments.some((att) => att.isImage) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  {newAttachments
                    .filter((att) => att.isImage)
                    .map((att, idx) => {
                      const realIdx = newAttachments.findIndex((a) => a === att);
                      return (
                        <div
                          key={realIdx}
                          style={{
                            position: "relative",
                            width: "84px",
                            height: "84px",
                            borderRadius: "8px",
                            overflow: "hidden",
                            border: "1px solid #bfdbfe",
                            boxShadow: "0 1px 4px rgba(0,0,0,0.12)",
                            background: "#000",
                            cursor: "pointer",
                          }}
                          onClick={() => setPreviewImage(att.fileUrl)}
                          title="Bấm để xem ảnh phóng to"
                        >
                          <img
                            src={att.fileUrl}
                            alt={att.fileName}
                            style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.9 }}
                          />
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              background: "rgba(0, 0, 0, 0.25)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Icon iconName="RedEye" style={{ color: "#fff", fontSize: "16px" }} />
                          </div>
                          <div
                            style={{
                              position: "absolute",
                              top: "4px",
                              right: "4px",
                              background: "rgba(239, 68, 68, 0.9)",
                              borderRadius: "50%",
                              width: "20px",
                              height: "20px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              zIndex: 5,
                            }}
                            title="Xóa hình ảnh này"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveNewAttachment(realIdx);
                            }}
                          >
                            <Icon iconName="Cancel" style={{ color: "#fff", fontSize: "10px" }} />
                          </div>
                          <div
                            style={{
                              position: "absolute",
                              bottom: 0,
                              left: 0,
                              right: 0,
                              background: "rgba(0,0,0,0.65)",
                              color: "#fff",
                              fontSize: "10px",
                              padding: "2px 4px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {att.fileName}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Danh sách Tệp Tài liệu không phải Ảnh */}
              {newAttachments.some((att) => !att.isImage) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {newAttachments
                    .filter((att) => !att.isImage)
                    .map((att, idx) => {
                      const realIdx = newAttachments.findIndex((a) => a === att);
                      return (
                        <div
                          key={realIdx}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            background: "#eff6ff",
                            border: "1px solid #bfdbfe",
                            borderRadius: "6px",
                            padding: "6px 10px",
                            fontSize: "12px",
                            color: "#1e40af",
                          }}
                        >
                          <Icon iconName="Attach" style={{ fontSize: "14px", color: "#2563eb" }} />
                          <span style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {att.fileName}
                          </span>
                          <Icon
                            iconName="Cancel"
                            style={{ fontSize: "12px", color: "#ef4444", cursor: "pointer", marginLeft: "4px" }}
                            title="Xóa tệp đính kèm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveNewAttachment(realIdx);
                            }}
                          />
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>
      </form>

      {/* Modal Lightbox Xem trước Hình ảnh Phóng to */}
      <Modal
        isOpen={!!previewImage}
        onClose={() => setPreviewImage(null)}
        title="Xem trước hình ảnh sự cố"
        headerIcon="RedEye"
        size="large"
        closeOnOverlayClick={true}
      >
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "8px 0" }}>
          {previewImage && (
            <img
              src={previewImage}
              alt="Review ảnh sự cố"
              style={{ maxWidth: "100%", maxHeight: "calc(80vh - 60px)", objectFit: "contain", borderRadius: "6px" }}
            />
          )}
        </div>
      </Modal>
    </Modal>
  );
};
