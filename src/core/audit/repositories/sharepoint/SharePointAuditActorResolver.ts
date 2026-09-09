import { SPHttpClient } from "@microsoft/sp-http";
import { fetchWithRetryAndTimeout } from "../../../helper/httpHelper";
import { ENV_TSS_EMPLOYEES_LIST_TITLE } from "@config/EnvConfig";
import { IAuditVersion } from "../../models/IAuditVersion";

export class SharePointAuditActorResolver {
  public static async enrichActorNames(
    versions: IAuditVersion[],
    httpClient: SPHttpClient,
    webAbsoluteUrl: string
  ): Promise<void> {
    const distinctIdentifiers = new Set<string>();
    for (const v of versions) {
      if (v.createdByEmail) {
        const id = v.createdByEmail.trim().toLowerCase();
        if (id) {
          distinctIdentifiers.add(id);
        }
      }
    }

    if (distinctIdentifiers.size === 0) {
      return;
    }

    const identifiers = Array.from(distinctIdentifiers);
    const CHUNK_SIZE = 20;
    const rawListName = ENV_TSS_EMPLOYEES_LIST_TITLE || "TSS_Employees";
    const sanitizedListName = rawListName.replace(/'/g, "''");

    const emailMap = new Map<string, { Title?: string; FullName?: string }>();
    const keyMap = new Map<string, { Title?: string; FullName?: string }>();

    for (let i = 0; i < identifiers.length; i += CHUNK_SIZE) {
      const chunk = identifiers.slice(i, i + CHUNK_SIZE);

      const filterParts = chunk.map(id => {
        const escaped = id.replace(/'/g, "''");
        return `(Email eq '${escaped}' or EmployeeKey eq '${escaped}')`;
      });
      const filterString = filterParts.join(" or ");

      let endpoint: string | null = `${webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedListName}')/items?$select=Title,FullName,Email,EmployeeKey&$filter=${encodeURIComponent(filterString)}&$top=200`;

      try {
        while (endpoint) {
          const response = await fetchWithRetryAndTimeout(httpClient, endpoint, "GET");

          if (!response.ok) {
            break;
          }

          const json = await response.json();
          const items = json.value || json.d?.results || (Array.isArray(json.d) ? json.d : []);

          for (const item of items) {
            const email = (item.Email || "").trim().toLowerCase();
            const key = (item.EmployeeKey || "").trim().toLowerCase();
            const nameInfo = { Title: item.Title, FullName: item.FullName };

            if (email && !emailMap.has(email)) {
              emailMap.set(email, nameInfo);
            }
            if (key && !keyMap.has(key)) {
              keyMap.set(key, nameInfo);
            }
          }

          const rawNext = json["@odata.nextLink"] || json["odata.nextLink"] || json.d?.__next || null;
          if (rawNext) {
            if (rawNext.startsWith("http://") || rawNext.startsWith("https://")) {
              endpoint = rawNext;
            } else if (rawNext.startsWith("/")) {
              const urlObj = new URL(webAbsoluteUrl);
              endpoint = `${urlObj.origin}${rawNext}`;
            } else {
              endpoint = `${webAbsoluteUrl}/${rawNext}`;
            }
          } else {
            endpoint = null;
          }
        }
      } catch (err) {
        // Silently ignore network errors to preserve original actor names
        // and not break the audit history fetching.
      }
    }

    for (const v of versions) {
      if (!v.createdByEmail) continue;
      const lookupId = v.createdByEmail.trim().toLowerCase();
      if (!lookupId) continue;

      let employee = emailMap.get(lookupId);
      if (!employee) {
        employee = keyMap.get(lookupId);
      }

      if (employee) {
        const title = (employee.Title || "").trim();
        const fullName = (employee.FullName || "").trim();
        const preferredName = title !== "" ? title : (fullName !== "" ? fullName : null);

        if (preferredName) {
          v.createdByName = preferredName;
        }
      }
    }
  }
}
