import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import type { ITicketCustomerOption } from "./TicketScopeFields";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketQuickEmailSuggestionModalProps {
  readonly isOpen: boolean;
  readonly initialEmail?: string;
  readonly initialDisplayName?: string;
  readonly isSubmitting?: boolean;
  readonly customers?: readonly ITicketCustomerOption[];
  readonly onClose: () => void;
  readonly onSubmit: (input: {
    email: string;
    displayName: string;
    customerCode?: string;
  }) => Promise<void> | void;
}

export const TicketQuickEmailSuggestionModal: React.FC<ITicketQuickEmailSuggestionModalProps> = ({
  isOpen,
  initialEmail = "",
  initialDisplayName = "",
  isSubmitting = false,
  customers = [],
  onClose,
  onSubmit,
}) => {
  const [customerCode, setCustomerCode] = React.useState("");
  const [displayName, setDisplayName] = React.useState(initialDisplayName);
  const [email, setEmail] = React.useState(initialEmail);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitError, setSubmitError] = React.useState<string>();

  const prevIsOpenRef = React.useRef(isOpen);

  // Reset form state when modal transitions from closed to open
  React.useEffect(() => {
    if (!prevIsOpenRef.current && isOpen) {
      setCustomerCode("");
      setDisplayName(initialDisplayName?.trim() || "");
      setEmail(initialEmail.trim());
      setErrors({});
      setSubmitError(undefined);
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialEmail, initialDisplayName]);

  const customerCodeOptions = React.useMemo(
    () => customers
      .filter((customer) => customer.code)
      .map((customer) => ({ value: customer.code as string, label: `${customer.code} — ${customer.label}` })),
    [customers],
  );

  const handleSelectCustomerCode = (code: string): void => {
    setCustomerCode(code);
    const matched = customers.find((customer) => customer.code === code);
    if (matched) {
      setDisplayName(matched.label);
      if (matched.email) setEmail(matched.email);
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!displayName.trim()) {
      newErrors.displayName = "Vui lòng nhập tên hiển thị.";
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      newErrors.email = "Vui lòng nhập email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      newErrors.email = "Định dạng email không hợp lệ.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (event?: React.FormEvent): Promise<void> => {
    if (event) event.preventDefault();
    if (isSubmitting) return;

    if (!validate()) return;

    setSubmitError(undefined);
    try {
      await onSubmit({
        email: email.trim(),
        displayName: displayName.trim(),
        customerCode: customerCode.trim() || undefined,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Không thể lưu gợi ý Email. Vui lòng thử lại.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Thêm gợi ý Email"
      headerIcon="ContactCard"
      size="medium"
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, width: "100%" }}>
          <ActionButton
            label="Hủy"
            iconName="Cancel"
            variant="ghost"
            onClick={onClose}
            disabled={isSubmitting}
          />
          <ActionButton
            label={isSubmitting ? "Đang lưu..." : "Lưu gợi ý"}
            iconName="Add"
            variant="full"
            loading={isSubmitting}
            onClick={handleSubmit}
            disabled={isSubmitting}
          />
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {submitError && <InlineAlert type="error" message={submitError} />}

        <div className={styles.field}>
          <DropdownField
            label="Mã khách hàng"
            placeholder="Tìm theo mã hoặc tên khách hàng..."
            searchable
            searchPlaceholder="Tìm khách hàng..."
            value={customerCode}
            options={customerCodeOptions}
            disabled={isSubmitting}
            onChange={handleSelectCustomerCode}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="quick-email-suggestion-name">
              Tên hiển thị <b>*</b>
            </label>
            <input
              id="quick-email-suggestion-name"
              className={`${styles.textInput} ${errors.displayName ? styles.hasError : ""}`}
              placeholder="Ví dụ: Công ty Cổ phần Viễn thông..."
              value={displayName}
              disabled={isSubmitting}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (errors.displayName) setErrors((prev) => ({ ...prev, displayName: "" }));
              }}
            />
            {errors.displayName && <span className={styles.fieldError}>{errors.displayName}</span>}
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="quick-email-suggestion-email">
              Email <b>*</b>
            </label>
            <input
              id="quick-email-suggestion-email"
              type="email"
              className={`${styles.textInput} ${errors.email ? styles.hasError : ""}`}
              placeholder="contact@customer.vn"
              value={email}
              disabled={isSubmitting}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
              }}
            />
            {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
          </div>
        </div>
      </form>
    </Modal>
  );
};
