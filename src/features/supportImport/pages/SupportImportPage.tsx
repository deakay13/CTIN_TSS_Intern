import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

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
    return <PageLayout title="Nhập và đối soát"><PageState kind="empty" message="Chưa có dữ liệu nhập để xem trước." /></PageLayout>;
  }

  const canConfirm = preview.invalidRecordCount === 0 && !isConfirming && !!onConfirm;
  return (
    <PageLayout title="Nhập và đối soát">
      <p>{preview.totalRecordCount} staged records</p>
      <p>{preview.invalidRecordCount} records require correction</p>
      <button
        type="button"
        disabled={!canConfirm}
        onClick={() => onConfirm?.(preview.batchId)}
      >
        Confirm import
      </button>
    </PageLayout>
  );
};

export default SupportImportPage;
