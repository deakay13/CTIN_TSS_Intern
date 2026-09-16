export { default as AssetRepository } from "./repositories/AssetRepository";
export { default as SupportProjectRepository } from "./repositories/SupportProjectRepository";
export { default as SupportCategoryRepository } from "./repositories/SupportCategoryRepository";
export { default as SeverityRepository } from "./repositories/SeverityRepository";
export { default as SupportCategoryService } from "./services/SupportCategoryService";
export { ASSET_STATUSES, type AssetStatus, type IAsset } from "./models/IAsset";
export type { ISupportCatalogRepository } from "./models/ISupportCatalogRepository";
export type { ISupportProject } from "./models/ISupportProject";
export type { IDeviceRmaHistoryNavigation } from "./models/IDeviceRmaHistoryNavigation";
export type { ISeverity, ISeverityRepository } from "./models/ISeverity";
export type { ISupportCategory, ISupportCategoryRepository } from "./models/ISupportCategory";
export { SupportProjectsPage } from "./pages/SupportProjectsPage";
export { AssetsPage } from "./pages/AssetsPage";
export { SupportCategoriesPage } from "./pages/SupportCategoriesPage";
export { TicketChannelsPage } from "./pages/TicketChannelsPage";
export { default as SupportProjectService } from "./services/SupportProjectService";
export { default as AssetService } from "./services/AssetService";
export { default as SupportCategoryManagementService } from "./services/SupportCategoryManagementService";
export { default as SharePointSupportCatalogManagement } from "./services/SharePointSupportCatalogManagement";
export { useCatalogEditorVM, type ICatalogEditor, type ICatalogEditorVM } from "./viewmodels/useCatalogEditorVM";
export { AssetCatalogManager } from "./components/AssetCatalogManager";
export type {
  IAssetDraft,
  IAssetListPage,
  IAssetListPageRequest,
  ISupportCatalogManagement,
  ISupportCategoryDraft,
  ISupportProjectDraft,
} from "./models/ISupportCatalogManagement";


export {
  MDM_PERMISSION_ACTION_CODES,
  MDM_PERMISSION_ACTION_CODE_LIST,
} from "./constants";
export type { MdmPermissionActionCode } from "./constants";
export { MdmAccessService, MdmAuthorizationError } from "./services/MdmAccessService";
export type { IMdmAccessSnapshot, IMdmActionAuthorizer } from "./services/MdmAccessService";
export { MdmAccessProvider, useMdmAccess } from "./ui/MdmAccessContext";
export type { IMdmAccessContextValue, IMdmAccessProviderProps } from "./ui/MdmAccessContext";
export { MdmPageShell } from "./ui/MdmPageShell";
export { default as TicketChannelRepository, TicketChannelConcurrencyError } from "./repositories/TicketChannelRepository";
export { default as InMemoryTicketChannelRepository } from "./services/InMemoryTicketChannelRepository";
export { default as TicketChannelManagementService } from "./services/TicketChannelManagementService";
export type { ITicketChannel, ITicketChannelDraft, ITicketChannelSaveOptions } from "./models/ITicketChannel";
export type { ITicketChannelRepository } from "./repositories/interfaces/ITicketChannelRepository";
