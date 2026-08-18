import * as React from "react";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { useProjectDataImportVM } from "../viewmodels/useProjectDataImportVM";
import { SPHttpClient } from "@microsoft/sp-http";
import { useMdmAccess, MDM_PERMISSION_ACTION_CODES } from "@features/supportCatalog";

export interface IProjectDataImportPageProps {
  spHttpClient: SPHttpClient;
  siteUrl: string;
}

const ProjectDataImportPage: React.FC<IProjectDataImportPageProps> = ({ spHttpClient, siteUrl }) => {
  const vm = useProjectDataImportVM({ spHttpClient, siteUrl });
  const { isLoading: isAccessLoading, access } = useMdmAccess();
  
  const canImport = access.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);

  return (
    <PageLayout title="Nhập dữ liệu dự án" description="Tải lên tập tin Excel hoặc CSV để đồng bộ Khách hàng, Vendor, PO, Thiết bị và Dự án.">
      {isAccessLoading ? (
        <PageState kind="loading" message="Đang xác minh quyền hạn..." />
      ) : !canImport ? (
        <PageState kind="error" message="Bạn không có quyền Import dữ liệu danh mục dự án. (Mã quyền yêu cầu: mdm.import.execute)" />
      ) : (
        <>
          <section style={{ marginBottom: 20 }}>
            <input 
              type="file" 
              accept=".xlsx,.csv"
              aria-label="Chọn tập tin dữ liệu dự án"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void vm.handleFileChange(f);
              }} 
              disabled={vm.isWorking}
            />
          </section>

          {vm.error && <PageState kind="error" message={vm.error} />}

          {vm.records.length > 0 && !vm.error && (
            <section style={{ padding: 16, backgroundColor: "#f3f2f1", marginBottom: 20 }}>
              <h3>Xem trước</h3>
              <p>Tìm thấy: {vm.records.length} dòng dữ liệu</p>
              <button 
                type="button" 
                disabled={vm.isWorking} 
                onClick={() => { void vm.startImport(); }}
                style={{ padding: "8px 16px", cursor: vm.isWorking ? "not-allowed" : "pointer", backgroundColor: "#0078d4", color: "white", border: "none" }}
              >
                {vm.isWorking ? "Đang xử lý..." : "Bắt đầu Import"}
              </button>
            </section>
          )}

          {vm.isWorking && vm.progress > 0 && (
            <section>
              <p>{vm.statusMessage}</p>
              <div style={{ width: "100%", backgroundColor: "#e1dfdd", height: 8, marginTop: 8 }}>
                <div style={{ width: `${vm.progress}%`, backgroundColor: "#0078d4", height: "100%", transition: "width 0.3s" }} />
              </div>
            </section>
          )}

          {!vm.isWorking && vm.progress === 100 && !vm.error && (
            <>
              <PageState kind="empty" message={`Đã nhập thành công ${vm.result?.importedRows || 0} dòng dữ liệu.`} />
              {vm.result && vm.result.failedRows.length > 0 && (
                <section aria-label="Các dòng nhập không thành công" style={{ marginTop: 16 }}>
                  <h3>Các dòng cần kiểm tra</h3>
                  <ul>
                    {vm.result.failedRows.map(failure => <li key={`${failure.sourceRow}-${failure.message}`}>Dòng {failure.sourceRow}: {failure.message}</li>)}
                  </ul>
                </section>
              )}
              {vm.result && vm.result.conflicts.length > 0 && (
                <section aria-label="Các dữ liệu xung đột" style={{ marginTop: 16 }}>
                  <h3>Các dữ liệu xung đột đã giữ nguyên</h3>
                  <ul>
                    {vm.result.conflicts.map(conflict => <li key={`${conflict.sourceRow}-${conflict.entity}-${conflict.field}`}>Dòng {conflict.sourceRow}: {conflict.entity} · {conflict.field} đang là “{conflict.existingValue}”, file là “{conflict.importValue}”.</li>)}
                  </ul>
                </section>
              )}
            </>
          )}
        </>
      )}
    </PageLayout>
  );
};

export default ProjectDataImportPage;
