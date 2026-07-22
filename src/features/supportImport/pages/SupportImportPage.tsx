import * as React from "react";

import type { IImportPreview } from "../models/IImportValidation";

export interface ISupportImportPageProps {
  preview?: IImportPreview;
  isConfirming?: boolean;
  onConfirm?: (batchId: string) => void;
}

const SupportImportPage: React.FC<ISupportImportPageProps> = ({
  preview,
  isConfirming = false,
  onConfirm,
}) => {
  if (!preview) {
    return <section aria-label="Support catalog import" />;
  }

  const canConfirm = preview.invalidRecordCount === 0 && !isConfirming && !!onConfirm;
  return (
    <section aria-label="Support catalog import">
      <p>{preview.totalRecordCount} staged records</p>
      <p>{preview.invalidRecordCount} records require correction</p>
      <button
        type="button"
        disabled={!canConfirm}
        onClick={() => onConfirm?.(preview.batchId)}
      >
        Confirm import
      </button>
    </section>
  );
};

export default SupportImportPage;
