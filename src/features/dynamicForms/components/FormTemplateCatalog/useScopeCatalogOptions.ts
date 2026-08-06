import * as React from "react";
import type { IDropdownOption } from "@fluentui/react";
import type { FormScopeType } from "../../models/formTemplate";
import type { IFrmScopeCatalogPort } from "../../contracts/IFrmScopeCatalogPort";

/**
 * Loads scope keys from the active catalog adapter. An unavailable or empty
 * SharePoint catalog remains empty so a synthetic key cannot be saved.
 */
export function useScopeCatalogOptions(
  scopeType: FormScopeType,
  scopeCatalogPort?: IFrmScopeCatalogPort,
  setScopeValueKey?: React.Dispatch<React.SetStateAction<string>>,
): readonly IDropdownOption[] {
  const [scopeValueOptions, setScopeValueOptions] = React.useState<
    readonly IDropdownOption[]
  >([]);

  React.useEffect(() => {
    if (scopeType === "Default") {
      setScopeValueKey?.("");
      setScopeValueOptions([]);
      return;
    }

    let isMounted = true;
    const loadOptions = async (): Promise<void> => {
      if (!scopeCatalogPort?.listScopeOptions) {
        if (isMounted) {
          setScopeValueOptions([]);
          setScopeValueKey?.("");
        }
        return;
      }

      try {
        const fetched = await scopeCatalogPort.listScopeOptions(scopeType);
        if (!isMounted) return;

        const mapped: IDropdownOption[] = fetched.map((option) => ({
          key: option.key,
          text: option.text,
        }));
        setScopeValueOptions(mapped);
        setScopeValueKey?.((previous) =>
          previous && mapped.some((option) => option.key === previous)
            ? previous
            : String(mapped[0]?.key || ""),
        );
      } catch {
        // Do not mask a SharePoint failure with a static/mock catalog.
        if (isMounted) {
          setScopeValueOptions([]);
          setScopeValueKey?.("");
        }
      }
    };

    void loadOptions();
    return () => {
      isMounted = false;
    };
  }, [scopeType, scopeCatalogPort, setScopeValueKey]);

  return scopeValueOptions;
}
