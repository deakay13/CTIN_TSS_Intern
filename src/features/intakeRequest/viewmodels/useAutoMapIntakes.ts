import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IIntakeRequest } from "../models/IIntakeRequest";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";
import type IntakeService from "../services/IntakeService";

export function useAutoMapIntakes(
  requests: readonly IIntakeRequest[],
  context: WebPartContext | undefined,
  service: IntakeService,
  refresh: () => Promise<void>
) {
  const isSyncingRef = React.useRef(false);

  React.useEffect(() => {
    if (!context || !requests || requests.length === 0 || isSyncingRef.current) return;

    const unmappedItems = requests.filter(
      (r) => r.sourceMessageId && !r.suggestedCustomerId
    );

    if (unmappedItems.length === 0) return;

    const performSync = async () => {
      isSyncingRef.current = true;
      try {
        const lookupRepo = new CatalogLookupRepository(context);
        const [customerOptions, projectOptions, assetOptions] = await Promise.all([
          lookupRepo.getCustomerOptions().catch(() => []),
          lookupRepo.getProjectOptions().catch(() => []),
          lookupRepo.getAssetOptions().catch(() => []),
        ]);

        if (!customerOptions?.length || !projectOptions?.length) return;

        let hasUpdates = false;

        for (const item of unmappedItems) {
          const emailVal = item.senderEmail || "";
          const nameVal = item.senderName || "";
          if (!emailVal && !nameVal) continue;

          const isMatch = (a?: string | number, b?: string | number) => {
            if (a === undefined || a === null || b === undefined || b === null) return false;
            const strA = String(a).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const strB = String(b).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            return strA && strB && strA === strB;
          };

          let foundCust = customerOptions.find((c) => {
            if (emailVal && c.email && emailVal.toLowerCase().trim() === c.email.toLowerCase().trim()) return true;
            if (nameVal && c.name && nameVal.toLowerCase().trim() === c.name.toLowerCase().trim()) return true;
            return false;
          });

          if (!foundCust && emailVal && emailVal.includes("@")) {
            foundCust = customerOptions.find((c) => {
              if (c.email && c.email.includes("@")) {
                const domain1 = emailVal.split("@")[1].toLowerCase().trim();
                const domain2 = c.email.split("@")[1].toLowerCase().trim();
                const publicDomains = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com"];
                if (domain1 === domain2 && !publicDomains.includes(domain1)) return true;
              }
              return false;
            });
          }

          if (foundCust && foundCust.id) {
            const custIdStr = foundCust.value; // keep this to match projects by code
            const matchedProjects = projectOptions.filter((p) => {
              return isMatch(p.customerId, foundCust.id) || isMatch(p.customerId, custIdStr) || isMatch(p.customerCode, custIdStr) || isMatch(p.customerName, custIdStr);
            });

            try {
              const metadata: any = {
                suggestedCustomerId: Number(foundCust.id),
              };
              if (matchedProjects.length === 1 && matchedProjects[0].id) {
                metadata.suggestedProjectId = Number(matchedProjects[0].id);
                
                // If the project has exactly 1 device, map it too
                const matchedAssets = assetOptions.filter(a => isMatch(a.projectId, matchedProjects[0].id));
                if (matchedAssets.length === 1 && matchedAssets[0].value) {
                  metadata.suggestedSerial = Number(matchedAssets[0].value);
                  metadata.suggestedDeviceId = Number(matchedAssets[0].value);
                }
              }
              await service.systemPatchIntakeMetadata(item.id, metadata);
              hasUpdates = true;
            } catch (err) {
              console.error(`Failed to auto-map intake ${item.id}`, err);
            }
          }
        }

        if (hasUpdates) {
          await refresh();
        }
      } catch (err) {
        console.error("AutoMap error:", err);
      } finally {
        isSyncingRef.current = false;
      }
    };

    void performSync();
  }, [requests, context, service, refresh]);
}
