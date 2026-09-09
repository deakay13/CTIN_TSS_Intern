import * as React from "react";
import { Dropdown, MessageBar, MessageBarType, Panel, PanelType, PrimaryButton, TextField, Toggle } from "@fluentui/react";

import type { IApprovedCommunicationMailbox, CommunicationProfileScopeType, IVendorCommunicationProfile } from "../contracts/TicketCommunicationContracts";
import styles from "../styles/TicketCommunication.module.scss";

export interface IVendorCommunicationProfileDrawerProps {
  readonly open: boolean;
  readonly profile?: IVendorCommunicationProfile;
  readonly approvedMailboxes: readonly IApprovedCommunicationMailbox[];
  readonly saving: boolean;
  readonly error?: string;
  readonly readiness?: { readonly ready: boolean; readonly reasons: readonly string[] };
  readonly onDismiss: () => void;
  readonly onSave: (profile: Omit<IVendorCommunicationProfile, "id" | "version"> & { readonly id?: number; readonly expectedVersion?: string }) => Promise<void>;
}

const SCOPE_OPTIONS: readonly { key: CommunicationProfileScopeType; text: string }[] = [
  { key: "Global", text: "Toàn cục" },
  { key: "Region", text: "Khu vực" },
  { key: "Project", text: "Dự án" },
  { key: "Service", text: "Dịch vụ" },
];

export const VendorCommunicationProfileDrawer: React.FC<IVendorCommunicationProfileDrawerProps> = ({ open, profile, approvedMailboxes, saving, error, readiness, onDismiss, onSave }) => {
  const [name, setName] = React.useState(profile?.profileName || "");
  const [key, setKey] = React.useState(profile?.profileKey || "");
  const [vendorId, setVendorId] = React.useState(String(profile?.vendorId || ""));
  const [to, setTo] = React.useState((profile?.to || []).map((item) => item.address).join("; "));
  const [cc, setCc] = React.useState((profile?.cc || []).map((item) => item.address).join("; "));
  const [sender, setSender] = React.useState(profile?.senderMailbox || "");
  const [scopeType, setScopeType] = React.useState<CommunicationProfileScopeType>(profile?.scopeType || "Global");
  const [scopeKey, setScopeKey] = React.useState(profile?.scopeKey || "");
  const [priority, setPriority] = React.useState(String(profile?.priority || 0));
  const [active, setActive] = React.useState(profile?.isActive === true);
  const [validation, setValidation] = React.useState<string>();
  const addresses = (value: string) => value.split(/[;,\n]/).map((item) => item.trim()).filter(Boolean).map((address) => ({ address, source: "Profile" as const }));

  React.useEffect(() => {
    if (!open) return;
    setName(profile?.profileName || "");
    setKey(profile?.profileKey || "");
    setVendorId(String(profile?.vendorId || ""));
    setTo((profile?.to || []).map((item) => item.address).join("; "));
    setCc((profile?.cc || []).map((item) => item.address).join("; "));
    setSender(profile?.senderMailbox || "");
    setScopeType(profile?.scopeType || "Global");
    setScopeKey(profile?.scopeKey || "");
    setPriority(String(profile?.priority || 0));
    setActive(profile?.isActive === true);
    setValidation(undefined);
  }, [open, profile]);

  const save = async () => {
    const mailboxApproved = approvedMailboxes.some((item) => item.address.toLowerCase() === sender.trim().toLowerCase());
    if (!name.trim() || !key.trim() || !Number(vendorId) || !addresses(to).length || !mailboxApproved || (scopeType !== "Global" && !scopeKey.trim())) {
      setValidation("Vui lòng nhập đủ tên cấu hình, khóa cấu hình, mã hãng, địa chỉ đến, mailbox gửi và phạm vi.");
      return;
    }
    setValidation(undefined);
    await onSave({
      id: profile?.id, expectedVersion: profile?.version, profileKey: key.trim(), profileName: name.trim(), vendorId: Number(vendorId),
      to: addresses(to), cc: addresses(cc), replyTo: [], senderMailbox: sender.trim(), scopeType,
      scopeKey: scopeType === "Global" ? undefined : scopeKey.trim(), priority: Number(priority) || 0, isActive: active,
    });
  };

  return (
    <Panel isOpen={open} onDismiss={onDismiss} type={PanelType.medium} headerText={profile ? "Sửa cấu hình email hãng" : "Cấu hình email hãng"} closeButtonAriaLabel="Đóng">
      <div className={styles.profileForm}>
        {(validation || error) && <MessageBar messageBarType={MessageBarType.error}>{validation || error}</MessageBar>}
        {readiness && !readiness.ready && readiness.reasons.length > 0 && (
          <MessageBar messageBarType={MessageBarType.warning}>
            Cấu hình chưa sẵn sàng kích hoạt: {readiness.reasons.join("; ")}
          </MessageBar>
        )}
        <TextField label="Tên cấu hình" value={name} onChange={(_, value) => setName(value || "")} required />
        <TextField label="Khóa cấu hình" value={key} onChange={(_, value) => setKey(value || "")} required />
        <TextField label="Mã hãng" value={vendorId} onChange={(_, value) => setVendorId(value || "")} required />
        <TextField label="Đến" value={to} onChange={(_, value) => setTo(value || "")} required />
        <TextField label="CC" value={cc} onChange={(_, value) => setCc(value || "")} />
        {approvedMailboxes.length === 0 && <MessageBar messageBarType={MessageBarType.warning}>Chưa có mailbox được phê duyệt và xác minh.</MessageBar>}
        <Dropdown
          label="Mailbox gửi CTIN"
          selectedKey={sender.toLowerCase() || undefined}
          options={approvedMailboxes.map((item) => ({ key: item.address.toLowerCase(), text: item.label }))}
          placeholder="Chọn mailbox đã phê duyệt"
          onChange={(_, option) => setSender(String(option?.key || ""))}
          disabled={approvedMailboxes.length === 0}
          required
        />
        <Dropdown label="Loại phạm vi" selectedKey={scopeType} options={SCOPE_OPTIONS as any} onChange={(_, option) => setScopeType((option?.key || "Global") as CommunicationProfileScopeType)} />
        {scopeType !== "Global" && <TextField label="Khóa phạm vi" value={scopeKey} onChange={(_, value) => setScopeKey(value || "")} required />}
        <TextField label="Độ ưu tiên" type="number" value={priority} onChange={(_, value) => setPriority(value || "0")} />
        <Toggle label="Đang hoạt động" checked={active} onChange={(_, checked) => setActive(Boolean(checked))} />
        <PrimaryButton text={saving ? "Đang lưu..." : "Lưu cấu hình"} disabled={saving} onClick={() => void save()} />
      </div>
    </Panel>
  );
};
