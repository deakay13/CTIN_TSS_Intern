import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_PROJECTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export default class ProjectLookupRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getProjectOptions(): Promise<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]> {
    const listTitle = ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects";
    const query = {
      select: ["Id", "Title", "ProjectCode", "ProjectName", "CustomerId/Id", "CustomerId/CustomerCode", "CustomerIdId"],
      expand: ["CustomerId"],
    };
    try {
      const items = await this.getAllItems<any>(listTitle, query);

      if (items && items.length > 0) {
        return items
          .map((item) => {
            const projName = item.ProjectName || item.Title || item.ProjectCode;
            const projCode = item.ProjectCode || projName;
            const label = projCode && projCode !== projName ? `${projCode} - ${projName}` : projName || projCode;
            const custObj = typeof item.CustomerId === "object" && item.CustomerId ? item.CustomerId : {};
            const custId = custObj.Id || item.CustomerIdId || (typeof item.CustomerId === "number" || typeof item.CustomerId === "string" ? item.CustomerId : undefined);
            const custLookupTitle = custObj.Title || custObj.CustomerCode || custObj.CustomerName || (typeof item.CustomerId === "string" ? item.CustomerId : undefined);
            return { 
              value: projCode, 
              label,
              code: projCode,
              name: projName,
              customerId: custId,
              customerCode: custLookupTitle,
              customerName: custLookupTitle,
              id: item.Id,
            };
          });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const responseJsonStart = errorMessage.indexOf("{");
      let sharePointError: unknown;
      if (responseJsonStart >= 0) {
        try {
          sharePointError = JSON.parse(errorMessage.slice(responseJsonStart));
        } catch {
          // The original message remains available in the diagnostic log.
        }
      }
      console.error(JSON.stringify({
        event: "TSS_PROJECT_OPTIONS_LOAD_FAILED",
        listTitle,
        select: query.select,
        expand: query.expand,
        message: responseJsonStart >= 0 ? errorMessage.slice(0, responseJsonStart).trim() : errorMessage,
        ...(sharePointError ? { sharePointError } : {}),
      }));
    }
    return [];
  }
}
