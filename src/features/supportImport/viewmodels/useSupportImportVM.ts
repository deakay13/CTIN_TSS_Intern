import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type { ISupportImportDataSource } from "../models/ISupportImportDataSource";
import type { IImportPreview, IImportReconciliation } from "../models/IImportValidation";
import type { IImportSchema, ITabularImportSource } from "../models/IImportSchema";

interface ISupportImportState {
  isWorking: boolean;
  preview?: IImportPreview;
  reconciliation?: IImportReconciliation;
  error?: string;
  successMessage?: string;
}

const INITIAL_STATE: ISupportImportState = { isWorking: false };

export interface IUseSupportImportVMOptions {
  dataSource: ISupportImportDataSource;
}

export const useSupportImportVM = ({ dataSource }: IUseSupportImportVMOptions) => {
  const [state, setState] = React.useState<ISupportImportState>(INITIAL_STATE);

  const run = React.useCallback(async (operation: () => Promise<void>): Promise<void> => {
    setState((current) => ({ ...current, isWorking: true, error: undefined, successMessage: undefined }));
    try {
      await operation();
    } catch (error) {
      setState((current) => ({
        ...current,
        error: toSupportDataAccessMessage(error, "Không thể xử lý lô dữ liệu.", "Nhập dữ liệu"),
      }));
    } finally {
      setState((current) => ({ ...current, isWorking: false }));
    }
  }, []);

  const stage = React.useCallback(async (source: ITabularImportSource, schema: IImportSchema): Promise<void> => {
    await run(async () => {
      const preview = await dataSource.stage(source, schema);
      setState({ isWorking: false, preview });
    });
  }, [dataSource, run]);

  const confirm = React.useCallback(async (): Promise<void> => {
    if (!state.preview) return;
    await run(async () => {
      const result = await dataSource.confirm(state.preview!.batchId);
      const reconciliation = await dataSource.reconcile(result.batch.id);
      setState({
        isWorking: false,
        preview: {
          ...state.preview!,
          validRecordCount: result.persistedRecordCount,
          invalidRecordCount: result.rejectedRecordCount,
        },
        reconciliation,
        successMessage: `Đã ghi ${result.persistedRecordCount} bản ghi.`,
      });
    });
  }, [dataSource, run, state.preview]);

  return { ...state, stage, confirm };
};
