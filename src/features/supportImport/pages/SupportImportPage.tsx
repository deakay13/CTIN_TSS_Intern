import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { ISupportImportDataSource } from "../models/ISupportImportDataSource";
import type { IImportSchema, ITabularImportSource } from "../models/IImportSchema";
import { useSupportImportVM } from "../viewmodels/useSupportImportVM";

export interface ISupportImportPageProps {
  schemas: readonly IImportSchema[];
  sources: readonly ITabularImportSource[];
  dataSource: ISupportImportDataSource;
}

const SupportImportPage: React.FC<ISupportImportPageProps> = ({
  schemas,
  sources,
  dataSource,
}) => {
  const vm = useSupportImportVM({ dataSource });
  const [schemaIndex, setSchemaIndex] = React.useState(0);
  const [sourceIndex, setSourceIndex] = React.useState(0);
  const selectedSchema = schemas[schemaIndex];
  const selectedSource = sources[sourceIndex];
  const canStage = !!selectedSchema && !!selectedSource && !vm.isWorking;
  const canConfirm = !!vm.preview && vm.preview.invalidRecordCount === 0 && !vm.isWorking;

  return (
    <PageLayout title="Nhập và đối soát" description="Kiểm tra dữ liệu trước khi ghi; chỉ lô hợp lệ mới được xác nhận.">
      {schemas.length === 0 || sources.length === 0 ? (
        <PageState kind="empty" message="Chưa có nguồn dữ liệu mock hoặc schema nhập phù hợp." />
      ) : (
        <>
          <label>
            Loại dữ liệu
            <select aria-label="Loại dữ liệu nhập" value={schemaIndex} onChange={(event) => setSchemaIndex(Number(event.target.value))}>
              {schemas.map((schema, index) => <option key={schema.entityType} value={index}>{schema.entityType}</option>)}
            </select>
          </label>
          <label>
            Nguồn dữ liệu
            <select aria-label="Nguồn dữ liệu nhập" value={sourceIndex} onChange={(event) => setSourceIndex(Number(event.target.value))}>
              {sources.map((source, index) => <option key={source.sourceName} value={index}>{source.sourceName}</option>)}
            </select>
          </label>
          <button
            type="button"
            aria-label="Xem trước dữ liệu nhập"
            disabled={!canStage}
            onClick={() => { if (selectedSource && selectedSchema) void vm.stage(selectedSource, selectedSchema); }}
          >
            Kiểm tra dữ liệu
          </button>
        </>
      )}
      {vm.error && <PageState kind="error" message={vm.error} />}
      {vm.preview && (
        <section data-preview={vm.preview.batchId} aria-label="Kết quả kiểm tra dữ liệu">
          <p>{vm.preview.totalRecordCount} bản ghi · {vm.preview.validRecordCount} hợp lệ · {vm.preview.invalidRecordCount} cần sửa</p>
          {vm.preview.validations.length > 0 && <ul>{vm.preview.validations.map((validation, index) => <li key={`${validation.code}-${validation.sourceRow || index}`}>Dòng {validation.sourceRow || "-"}: {validation.code}</li>)}</ul>}
          <button type="button" aria-label="Xác nhận nhập" disabled={!canConfirm} onClick={() => { void vm.confirm(); }}>Xác nhận nhập</button>
        </section>
      )}
      {vm.successMessage && <p role="status">{vm.successMessage}</p>}
      {vm.reconciliation && (
        <section data-reconciliation={vm.reconciliation.batchId} aria-label="Kết quả đối soát">
          <strong>{vm.reconciliation.isReconciled ? "Đối soát khớp" : "Đối soát chưa khớp"}</strong>
          <p>{vm.reconciliation.persistedRecordCount}/{vm.reconciliation.expectedRecordCount} bản ghi đã ghi.</p>
          {vm.reconciliation.outstandingBusinessKeys.length > 0 && <ul>{vm.reconciliation.outstandingBusinessKeys.map((key) => <li key={key}>{key}</li>)}</ul>}
        </section>
      )}
    </PageLayout>
  );
};

export default SupportImportPage;
