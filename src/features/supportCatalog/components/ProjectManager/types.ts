import type { IMdmListContextFilter } from "../../navigation/mdmNavigation";
import type { MdmGuidedCreationIntent } from "../../navigation/mdmGuidedCreation";

export interface IProjectNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly canViewAssets: boolean;
  readonly canViewCustomers: boolean;
  readonly canCreateProjects: boolean;
  readonly guidedIntent?: MdmGuidedCreationIntent;
  clearGuidedIntent(): void;
}
