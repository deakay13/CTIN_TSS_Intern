import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IParsedProjectRecord } from "./ProjectDataParser";

export class ProjectDataImportService {
  constructor(private spHttpClient: SPHttpClient, private siteUrl: string) {}

  public async importData(records: IParsedProjectRecord[], onProgress: (msg: string, percent: number) => void): Promise<void> {
    onProgress("Extracting distinct entities...", 5);

    const customers = new Set<string>();
    const vendors = new Set<string>();
    const devices = new Map<string, { deviceName: string, partNumber: string }>();

    for (const r of records) {
      if (r.customer) customers.add(r.customer);
      if (r.supplier) vendors.add(r.supplier);
      if (r.serialNumber) {
        devices.set(r.serialNumber, { deviceName: r.deviceName, partNumber: r.partNumber });
      }
    }

    onProgress("Syncing Customers...", 10);
    const customerMap = await this._syncEntities("TSS_Customers", "CustomerCode", Array.from(customers), (code) => ({ Title: code, CustomerCode: code, CustomerName: code, IsActive: true }));

    onProgress("Syncing Vendors...", 30);
    const vendorMap = await this._syncEntities("TSS_Vendor", "VendorID", Array.from(vendors), (code) => ({ Title: code, VendorID: code, VendorName: code }));

    onProgress("Syncing Devices...", 50);
    const deviceSerials = Array.from(devices.keys());
    const deviceMap = await this._syncEntities("TSS_Devices", "SerialNumberNormalized", deviceSerials, (serial) => {
      const dev = devices.get(serial);
      return { Title: serial, SerialNumberNormalized: serial, DeviceName: dev?.deviceName || serial, PartNumber: dev?.partNumber };
    });

    onProgress("Importing Projects...", 70);
    await this._importProjects(records, customerMap, vendorMap, deviceMap, onProgress);

    onProgress("Import completed successfully.", 100);
  }

  private async _syncEntities(listName: string, keyField: string, keys: string[], createPayload: (key: string) => any): Promise<Map<string, number>> {
    const idMap = new Map<string, number>();
    if (keys.length === 0) return idMap;

    const getUrl = `${this.siteUrl}/_api/web/lists/getbytitle('${listName}')/items?$select=Id,${keyField}&$top=4999`;
    const response = await this.spHttpClient.get(getUrl, SPHttpClient.configurations.v1);
    const data = await response.json();

    const existing = new Set<string>();
    for (const item of data.value || []) {
      const keyVal = item[keyField];
      if (keyVal) {
        idMap.set(keyVal, item.Id);
        existing.add(keyVal);
      }
    }

    const missing = keys.filter(k => !existing.has(k));
    if (missing.length === 0) return idMap;

    const postUrl = `${this.siteUrl}/_api/web/lists/getbytitle('${listName}')/items`;

    for (const key of missing) {
      const payload = createPayload(key);
      const options: ISPHttpClientOptions = { body: JSON.stringify(payload) };

      const createResponse = await this.spHttpClient.post(postUrl, SPHttpClient.configurations.v1, options);
      const created = await createResponse.json();
      idMap.set(key, created.Id);
    }

    return idMap;
  }

  private async _importProjects(records: IParsedProjectRecord[], customerMap: Map<string, number>, vendorMap: Map<string, number>, deviceMap: Map<string, number>, onProgress: (msg: string, percent: number) => void): Promise<void> {
    const listName = "TSS_Projects";

    const getUrl = `${this.siteUrl}/_api/web/lists/getbytitle('${listName}')/items?$select=Id,ProjectCode&$top=4999`;
    const existingResponse = await this.spHttpClient.get(getUrl, SPHttpClient.configurations.v1);
    const existingData = await existingResponse.json();
    const existingProjectIds = new Map<string, number>();
    for (const item of existingData.value || []) {
      if (item.ProjectCode) existingProjectIds.set(item.ProjectCode, item.Id);
    }

    let totalProcessed = 0;

    for (const r of records) {
      const payload = {
        Title: r.projectCode,
        ProjectCode: r.projectCode,
        ProjectName: r.projectName,
        ServiceStartDate: r.startDate || null,
        ServiceEndDate: r.endDate || null,
        SupStartDate: r.startDateSup || null,
        SupEndDate: r.endDateSup || null,
        CustomerWarning: r.customerWarning,
        VendorWarning: r.vendorWarning,
        CustomerIdId: customerMap.get(r.customer) || null,
        SupplierIdId: vendorMap.get(r.supplier) || null,
        DeviceIdId: deviceMap.get(r.serialNumber) || null
      };

      const existingId = existingProjectIds.get(r.projectCode);
      if (existingId) {
        const updateUrl = `${this.siteUrl}/_api/web/lists/getbytitle('${listName}')/items(${existingId})`;
        const options: ISPHttpClientOptions = {
          body: JSON.stringify(payload),
          headers: { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" },
        };
        await this.spHttpClient.post(updateUrl, SPHttpClient.configurations.v1, options);
      } else {
        const postUrl = `${this.siteUrl}/_api/web/lists/getbytitle('${listName}')/items`;
        const options: ISPHttpClientOptions = { body: JSON.stringify(payload) };
        const createResponse = await this.spHttpClient.post(postUrl, SPHttpClient.configurations.v1, options);
        const created = await createResponse.json();
        existingProjectIds.set(r.projectCode, created.Id);
      }

      totalProcessed++;
      if (totalProcessed % 10 === 0 || totalProcessed === records.length) {
        onProgress(`Importing Projects... (${totalProcessed}/${records.length})`, 70 + (totalProcessed / records.length) * 25);
      }
    }
  }
}
