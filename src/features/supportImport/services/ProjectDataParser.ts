export interface IParsedProjectRecord {
  id: string;
  projectCode: string;
  projectName: string;
  po: string;
  deviceName: string;
  partNumber: string;
  serialNumber: string;
  customer: string;
  startDate: string;
  endDate: string;
  supplier: string;
  startDateSup: string;
  endDateSup: string;
  customerWarning: string;
  vendorWarning: string;
  snWarranty: string;
}

export class ProjectDataParser {
  public static async parseCSV(file: File): Promise<IParsedProjectRecord[]> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const text = e.target?.result as string;
          resolve(this._processCsvText(text));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = (err) => reject(err);
      reader.readAsText(file, "UTF-8");
    });
  }

  private static _splitCsvLine(line: string): string[] {
    const fields: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];

      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
    fields.push(current);

    return fields;
  }

  private static _processCsvText(text: string): IParsedProjectRecord[] {
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
    if (lines.length < 2) return [];

    const headers = this._splitCsvLine(lines[0]).map(h => h.trim());
    const records: IParsedProjectRecord[] = [];

    for (let i = 1; i < lines.length; i++) {
      const parts = this._splitCsvLine(lines[i]);
      if (parts.length < headers.length) continue;

      records.push({
        id: parts[0]?.trim() || "",
        projectCode: parts[1]?.trim() || "",
        projectName: parts[2]?.trim() || "",
        po: parts[3]?.trim() || "",
        deviceName: parts[4]?.trim() || "",
        partNumber: parts[5]?.trim() || "",
        serialNumber: parts[6]?.trim() || "",
        customer: parts[7]?.trim() || "",
        startDate: parts[8]?.trim() || "",
        endDate: parts[9]?.trim() || "",
        supplier: parts[10]?.trim() || "",
        startDateSup: parts[11]?.trim() || "",
        endDateSup: parts[12]?.trim() || "",
        customerWarning: parts[13]?.trim() || "",
        vendorWarning: parts[14]?.trim() || "",
        snWarranty: parts[15]?.trim() || ""
      });
    }

    return records;
  }
}
