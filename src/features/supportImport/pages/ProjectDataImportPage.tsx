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
    <PageLayout title="Nhập dữ liệu dự án (CSV)" description="Tải lên file CSV database dự án để tự động chia vào các danh sách: Khách hàng, Vendor, Thiết bị, Dự án.">
      {isAccessLoading ? (
        <PageState kind="loading" message="Đang xác minh quyền hạn..." />
      ) : !canImport ? (
        <PageState kind="error" message="Bạn không có quyền Import dữ liệu danh mục dự án. (Mã quyền yêu cầu: mdm.import.execute)" />
      ) : (
        <>
          <section style={{ marginBottom: 20 }}>
            <input 
              type="file" 
              accept=".csv" 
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
              <h3>Preview</h3>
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
            <PageState kind="empty" message="Nhập dữ liệu thành công!" />
          )}
        </>
      )}
    </PageLayout>
  );
};

export default ProjectDataImportPage;
