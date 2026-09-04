import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import CommonLookupRepository from "./CommonLookupRepository";
import ProjectLookupRepository from "./ProjectLookupRepository";
import CustomerLookupRepository from "./CustomerLookupRepository";
import ProjectDeviceLookupRepository from "./ProjectDeviceLookupRepository";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";

export default class CatalogLookupRepository extends ListRepository {
  private commonLookup: CommonLookupRepository;
  private projectLookup: ProjectLookupRepository;
  private customerLookup: CustomerLookupRepository;
  private deviceLookup: ProjectDeviceLookupRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commonLookup = new CommonLookupRepository(context);
    this.projectLookup = new ProjectLookupRepository(context);
    this.customerLookup = new CustomerLookupRepository(context);
    this.deviceLookup = new ProjectDeviceLookupRepository(context);
  }

  public getVendorOptions() { return this.commonLookup.getVendorOptions(); }
  public getTicketOptions() { return this.commonLookup.getTicketOptions(); }
  public getEmployeeOptions() { return this.commonLookup.getEmployeeOptions(); }
  public getSlaOptions() { return this.commonLookup.getSlaOptions(); }
  public getSupportTeamOptions() { return this.commonLookup.getSupportTeamOptions(); }
  public getSeverityOptions() { return this.commonLookup.getSeverityOptions(); }
  public getTechnologyOptions() { return this.commonLookup.getTechnologyOptions(); }
  public getRegionOptions() { return this.commonLookup.getRegionOptions(); }
  public getPoOptions() { return this.commonLookup.getPoOptions(); }
  public getProjectOptions() { return this.projectLookup.getProjectOptions(); }
  public getCustomerOptions() { return this.customerLookup.getCustomerOptions(); }
  public getAssetOptions() { return this.deviceLookup.getAssetOptions(); }
  public getDeviceOptions() { return this.deviceLookup.getDeviceOptions(); }
  public findDeviceIdsBySerialNumbers(serialNumbers: readonly string[]) { return this.deviceLookup.findDeviceIdsBySerialNumbers(serialNumbers); }
  public getProjectAssets(projectId: number) { return this.deviceLookup.getProjectAssets(projectId); }
  public getProjectsByDeviceIds(deviceIds: readonly number[]) { return this.deviceLookup.getProjectsByDeviceIds(deviceIds); }
  public invalidateDeviceData(): void {
    this.deviceLookup.clearCache();
    this.projectLookup.clearCache();
  }
  public invalidateProjectDeviceContext(projectId: number) { this.deviceLookup.invalidateProjectDeviceContext(projectId); }
  public getProjectDeviceOptions(projectId: number, keyword: string, nextLink?: string) { return this.deviceLookup.getProjectDeviceOptions(projectId, keyword, nextLink); }
  public searchDeviceOptions(keyword: string, selectedIds?: readonly string[], nextLink?: string) { return this.deviceLookup.searchDeviceOptions(keyword, selectedIds, nextLink); }
}
