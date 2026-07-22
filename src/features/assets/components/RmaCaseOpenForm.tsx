import * as React from "react";

export interface IRmaCaseOpenFormProps {
  ticketId: number;
  assetId: number;
  originalSerialNumber: string;
  isSubmitting?: boolean;
  onOpen(ticketId: number, assetId: number, originalSerialNumber: string, vendorCaseReference?: string): Promise<void> | void;
}

export const RmaCaseOpenForm: React.FC<IRmaCaseOpenFormProps> = ({
  ticketId,
  assetId,
  originalSerialNumber,
  isSubmitting,
  onOpen,
}) => {
  const [vendorCaseReference, setVendorCaseReference] = React.useState("");
  const submit = (): void => {
    if (!originalSerialNumber.trim()) return;
    void onOpen(ticketId, assetId, originalSerialNumber.trim(), vendorCaseReference.trim() || undefined);
  };

  return (
    <fieldset disabled={isSubmitting}>
      <legend>Mở hồ sơ RMA</legend>
      <p>Serial gốc: {originalSerialNumber}</p>
      <label>Mã hồ sơ nhà cung cấp<input aria-label="Mã hồ sơ nhà cung cấp" value={vendorCaseReference} onChange={(event) => setVendorCaseReference(event.target.value)} /></label>
      <button type="button" aria-label={`Mở RMA cho ticket #${ticketId}`} disabled={!originalSerialNumber.trim() || isSubmitting} onClick={submit}>Mở RMA</button>
    </fieldset>
  );
};
