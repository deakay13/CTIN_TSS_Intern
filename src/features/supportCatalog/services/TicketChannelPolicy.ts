import type { ITicketChannel, ITicketChannelDraft } from "../models/ITicketChannel";

const CHANNEL_CODE_PATTERN = /^[A-Za-z0-9_-]{2,30}$/;

export interface ITicketChannelDraftErrors {
  readonly code?: string;
  readonly label?: string;
  readonly sortOrder?: string;
}

export const getTicketChannelDraftErrors = (
  draft: ITicketChannelDraft,
): ITicketChannelDraftErrors => {
  const code = (draft.code || "").trim();
  const label = (draft.label || "").trim();
  const sortOrder = Number(draft.sortOrder);
  return {
    code: !code
      ? "Vui lòng nhập mã kênh tiếp nhận."
      : !CHANNEL_CODE_PATTERN.test(code)
        ? "Mã kênh gồm 2–30 ký tự: chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới."
        : undefined,
    label: !label
      ? "Vui lòng nhập tên hiển thị của kênh tiếp nhận."
      : label.length > 200
        ? "Tên hiển thị không được vượt quá 200 ký tự."
        : undefined,
    sortOrder: !Number.isInteger(sortOrder) || sortOrder < 0
      ? "Thứ tự hiển thị phải là số nguyên không âm."
      : undefined,
  };
};

export const normalizeTicketChannelDraft = (
  draft: ITicketChannelDraft,
): ITicketChannelDraft => {
  const code = (draft.code || "").trim();
  const label = (draft.label || "").trim();
  const sortOrder = Number(draft.sortOrder);
  const validationErrors = Object.values(getTicketChannelDraftErrors(draft)).filter(Boolean);
  if (validationErrors.length > 0) throw new Error(validationErrors.join(" "));

  return { ...draft, code, label, sortOrder };
};

export const assertTicketChannelCodeUnique = (
  channels: readonly ITicketChannel[],
  draft: ITicketChannelDraft,
  currentId?: number,
): void => {
  const normalizedCode = draft.code.toLocaleLowerCase();
  if (channels.some((channel) => channel.id !== currentId && channel.code.toLocaleLowerCase() === normalizedCode)) {
    throw new Error(`Mã kênh "${draft.code}" đã tồn tại.`);
  }
};

export const assertTicketChannelMutationAllowed = (
  current: ITicketChannel,
  next: ITicketChannelDraft,
  referenced: boolean,
  confirmReferencedDeactivation: boolean,
): void => {
  if (current.isSystem && current.code !== next.code) {
    throw new Error("Không thể đổi mã của kênh hệ thống.");
  }
  if (current.isSystem && current.isActive && !next.isActive) {
    throw new Error("Không thể ngừng áp dụng kênh hệ thống.");
  }
  if (referenced && current.code !== next.code) {
    throw new Error("Không thể đổi mã kênh đã được sử dụng bởi phiếu yêu cầu.");
  }
  if (referenced && current.isActive && !next.isActive && !confirmReferencedDeactivation) {
    throw new Error("Kênh đã được sử dụng. Cần xác nhận trước khi ngừng áp dụng.");
  }
};
