import type { IImportConfirmationResult, IImportPreview, IImportReconciliation } from "./IImportValidation";
import type { IImportSchema, ITabularImportSource } from "./IImportSchema";

export interface ISupportImportDataSource {
  stage(source: ITabularImportSource, schema: IImportSchema): Promise<IImportPreview>;
  confirm(batchId: string): Promise<IImportConfirmationResult>;
  reconcile(batchId: string): Promise<IImportReconciliation>;
}
