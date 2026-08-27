import * as React from "react";
import {
  Dropdown,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
  Stack,
  TextField,
} from "@fluentui/react";
import { ConfirmDialog } from "@core/ui/fields";
import { Modal, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui";

import type {
  AdmTaxonomyKind,
  IAdmDomain,
  IAdmDomainDraft,
  IAdmDomainUpdate,
  IAdmSpecialization,
  IAdmSpecializationDraft,
  IAdmSpecializationUpdate,
  IAdmTechnology,
  IAdmTechnologyDraft,
  IAdmTechnologyUpdate,
} from "../../domain/models/AdmTaxonomy";
import { ADM_TAXONOMY_KIND_LABELS } from "../../domain/models/AdmTaxonomy";

type TaxonomyRecord = IAdmDomain | IAdmSpecialization | IAdmTechnology;
export type TaxonomyFormDraft =
  | IAdmDomainDraft
  | IAdmDomainUpdate
  | IAdmSpecializationDraft
  | IAdmSpecializationUpdate
  | IAdmTechnologyDraft
  | IAdmTechnologyUpdate;

export interface IAdmTaxonomyFormDialogProps {
  readonly isOpen: boolean;
  readonly kind: AdmTaxonomyKind;
  readonly item?: TaxonomyRecord;
  /** Parent preselected when the user continues from a parent record. */
  readonly initialParentId?: number;
  readonly domains: readonly IAdmDomain[];
  readonly specializations: readonly IAdmSpecialization[];
  readonly technologies?: readonly IAdmTechnology[];
  readonly isSaving: boolean;
  readonly errorMessage?: string;
  onDismiss(): void;
  onSave(draft: TaxonomyFormDraft): Promise<boolean>;
}

export const computeNextSortOrder = (items?: readonly { sortOrder?: number }[]): number => {
  if (!items || items.length === 0) return 1;
  const maxOrder = items.reduce((max, cur) => Math.max(max, cur.sortOrder ?? 0), 0);
  return maxOrder + 1;
};

type FieldErrors = Record<string, string | undefined>;

const emptyErrors = (): FieldErrors => ({ code: undefined, title: undefined, parent: undefined, sortOrder: undefined });

const FORM_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    height: "36px",
    backgroundColor: "#ffffff",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        borderColor: "#94a3b8",
      },
      ":focus-within": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
      "::after": {
        display: "none",
      },
    },
  },
  field: {
    fontSize: "13px",
    color: "#1e293b",
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: "13px",
        fontWeight: "600" as const,
        color: "#334155",
      },
    },
  },
};

const FORM_MULTILINE_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        borderColor: "#94a3b8",
      },
      ":focus-within": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
      "::after": {
        display: "none",
      },
    },
  },
  field: {
    fontSize: "13px",
    color: "#1e293b",
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: "13px",
        fontWeight: "600" as const,
        color: "#334155",
      },
    },
  },
};

const FORM_DROPDOWN_STYLES = {
  root: {
    width: "100%",
  },
  title: {
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    height: "36px",
    lineHeight: "34px",
    backgroundColor: "#ffffff",
    fontSize: "13px",
    color: "#1e293b",
    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.03)",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        borderColor: "#0078d4",
        backgroundColor: "#f8fafc",
      },
      ":focus": {
        borderColor: "#0078d4",
        boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.15)",
      },
    },
  },
  caretDownWrapper: {
    height: "34px",
    lineHeight: "34px",
    color: "#0078d4",
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: "13px",
        fontWeight: "600" as const,
        color: "#334155",
      },
    },
  },
  dropdownOptionText: {
    fontSize: "13px",
  },
};

const getParentId = (kind: AdmTaxonomyKind, item?: TaxonomyRecord): number | undefined => {
  if (!item) return undefined;
  if (kind === "specialization") return (item as IAdmSpecialization).domainId;
  if (kind === "technology") return (item as IAdmTechnology).specializationId;
  return undefined;
};

export const AdmTaxonomyFormDialog: React.FC<IAdmTaxonomyFormDialogProps> = ({
  isOpen,
  kind,
  item,
  initialParentId,
  domains,
  specializations,
  technologies,
  isSaving,
  errorMessage,
  onDismiss,
  onSave,
}) => {
  const isEdit = !!item;
  const label = ADM_TAXONOMY_KIND_LABELS[kind];
  const [code, setCode] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [englishName, setEnglishName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [sortOrder, setSortOrder] = React.useState("0");
  const [parentId, setParentId] = React.useState<number | undefined>();
  const [errors, setErrors] = React.useState<FieldErrors>(emptyErrors);
  const [isDiscardConfirmationOpen, setIsDiscardConfirmationOpen] = React.useState(false);
  const isParentLocked = !item && initialParentId !== undefined;

  React.useEffect(() => {
    if (!isOpen) return;
    setCode(item?.code || "");
    setTitle(item?.title || "");
    setEnglishName((item as IAdmDomain | undefined)?.englishName || "");
    setDescription(item?.description || "");
    if (item) {
      setSortOrder(String(item.sortOrder ?? 0));
    } else {
      const currentList =
        kind === "domain"
          ? domains
          : kind === "specialization"
            ? specializations
            : (technologies || []);
      setSortOrder(String(computeNextSortOrder(currentList)));
    }
    setParentId(getParentId(kind, item) ?? (!item ? initialParentId : undefined));
    setErrors(emptyErrors());
    setIsDiscardConfirmationOpen(false);
  }, [domains, initialParentId, isOpen, item, kind, specializations, technologies]);

  const parentLabel = kind === "specialization" ? "Lĩnh vực" : "Chuyên môn";
  const parentOptions = React.useMemo<IDropdownOption[]>(() => {
    if (kind === "specialization") {
      return domains
        .filter((record) => record.isActive)
        .map((record) => ({ key: record.id, text: `${record.title} (${record.code})` }));
    }
    if (kind === "technology") {
      return specializations
        .filter((record) => record.isActive)
        .map((record) => ({ key: record.id, text: `${record.title} (${record.code})` }));
    }
    return [];
  }, [domains, kind, specializations]);

  const handleSave = async (): Promise<void> => {
    const nextErrors = emptyErrors();
    if (!isEdit && !code.trim()) nextErrors.code = `Vui lòng nhập Mã ${label}.`;
    if (!title.trim()) nextErrors.title = `Vui lòng nhập Tên ${label}.`;
    if (kind !== "domain" && !parentId) nextErrors.parent = `Vui lòng chọn ${parentLabel}.`;
    const parsedSortOrder = sortOrder.trim() === "" ? NaN : Number(sortOrder);
    if (!Number.isFinite(parsedSortOrder) || parsedSortOrder < 0 || !Number.isInteger(parsedSortOrder)) {
      nextErrors.sortOrder = "Thứ tự hiển thị phải là số nguyên không âm.";
    }
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const base = {
      title: title.trim(),
      description: description.trim() || undefined,
      sortOrder: parsedSortOrder,
      isActive: item?.isActive !== false,
    };
    let draft: TaxonomyFormDraft;
    if (kind === "domain") {
      draft = isEdit
        ? { ...base, englishName: englishName.trim() || undefined } as IAdmDomainUpdate
        : { ...base, code: code.trim(), englishName: englishName.trim() || undefined } as IAdmDomainDraft;
    } else if (kind === "specialization") {
      draft = isEdit
        ? { ...base, domainId: parentId! } as IAdmSpecializationUpdate
        : { ...base, code: code.trim(), domainId: parentId! } as IAdmSpecializationDraft;
    } else {
      draft = isEdit
        ? { ...base, specializationId: parentId! } as IAdmTechnologyUpdate
        : { ...base, code: code.trim(), specializationId: parentId! } as IAdmTechnologyDraft;
    }

    if (await onSave(draft)) onDismiss();
  };

  const initialFormParentId = getParentId(kind, item) ?? (!item ? initialParentId : undefined);
  const isDirty = code !== (item?.code || "")
    || title !== (item?.title || "")
    || englishName !== ((item as IAdmDomain | undefined)?.englishName || "")
    || description !== (item?.description || "")
    || sortOrder !== (item ? String(item.sortOrder ?? 0) : String(computeNextSortOrder(kind === "domain" ? domains : kind === "specialization" ? specializations : (technologies || []))))
    || parentId !== initialFormParentId;

  const requestDismiss = (): void => {
    if (isSaving) return;
    if (isDirty) {
      setIsDiscardConfirmationOpen(true);
      return;
    }
    onDismiss();
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={requestDismiss}
        title={isEdit ? `Chỉnh sửa ${label}` : `Thêm ${label}`}
        headerIcon={kind === "domain" ? "Globe" : kind === "specialization" ? "BuildQueue" : "Code"}
        size="medium"
        closeOnOverlayClick={!isSaving}
        closeOnEscape={!isSaving}
        footer={(
          <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ width: "100%" }}>
            <ModalSecondaryButton disabled={isSaving} onClick={requestDismiss}>Hủy bỏ</ModalSecondaryButton>
            <ModalPrimaryButton loading={isSaving} onClick={() => void handleSave()}>
              {isEdit ? "Lưu thay đổi" : `Thêm ${label}`}
            </ModalPrimaryButton>
          </Stack>
        )}
      >
        <Stack tokens={{ childrenGap: 14 }} style={{ paddingTop: 4 }}>
        {(errorMessage || Object.values(errors).some(Boolean)) && (
          <MessageBar messageBarType={MessageBarType.error} role="alert">
            {errorMessage || "Vui lòng kiểm tra các trường bắt buộc trước khi lưu."}
          </MessageBar>
        )}
        <TextField
          label={`Mã ${label}`}
          required={!isEdit}
          value={code}
          disabled={isEdit || isSaving}
          errorMessage={errors.code}
          description={isEdit ? "Mã được giữ ổn định sau khi tạo." : "Mã là định danh duy nhất và không thể thay đổi sau khi tạo."}
          styles={FORM_TEXT_FIELD_STYLES}
          onChange={(_, value) => setCode(value || "")}
        />
        <TextField
          label={`Tên ${label}`}
          required
          value={title}
          disabled={isSaving}
          errorMessage={errors.title}
          styles={FORM_TEXT_FIELD_STYLES}
          onChange={(_, value) => setTitle(value || "")}
        />
        {kind === "domain" && (
          <TextField
            label="Tên tiếng Anh"
            value={englishName}
            disabled={isSaving}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, value) => setEnglishName(value || "")}
          />
        )}
        {kind !== "domain" && (
          <Stack tokens={{ childrenGap: 4 }}>
            <Dropdown
              label={parentLabel}
              required
              selectedKey={parentId}
              options={parentOptions}
              disabled={isSaving || parentOptions.length === 0 || isParentLocked}
              errorMessage={errors.parent || (parentOptions.length === 0 ? `Chưa có ${parentLabel.toLocaleLowerCase()} đang hoạt động để chọn.` : undefined)}
              placeholder={`Chọn ${parentLabel.toLocaleLowerCase()}`}
              styles={FORM_DROPDOWN_STYLES}
              onChange={(_, option) => setParentId(Number(option?.key))}
            />
            {isParentLocked && (
              <span style={{ color: "#64748b", fontSize: 12 }}>
                Được chọn từ bước trước.
              </span>
            )}
          </Stack>
        )}
        <TextField
          label="Thứ tự hiển thị"
          required
          type="number"
          min={0}
          step={1}
          value={sortOrder}
          disabled={isSaving}
          errorMessage={errors.sortOrder}
          styles={FORM_TEXT_FIELD_STYLES}
          onChange={(_, value) => setSortOrder(value ?? "")}
        />
        <TextField
          label="Mô tả"
          multiline
          rows={3}
          value={description}
          disabled={isSaving}
          styles={FORM_MULTILINE_TEXT_FIELD_STYLES}
          onChange={(_, value) => setDescription(value || "")}
        />
        </Stack>
      </Modal>

      <ConfirmDialog
        open={isDiscardConfirmationOpen}
        title="Thông tin chưa lưu"
        subText="Bạn có thay đổi chưa được lưu. Bạn có muốn thoát?"
        confirmLabel="Thoát không lưu"
        cancelLabel="Tiếp tục nhập"
        onConfirm={() => {
          setIsDiscardConfirmationOpen(false);
          onDismiss();
        }}
        onCancel={() => setIsDiscardConfirmationOpen(false)}
      />
    </>
  );
};
