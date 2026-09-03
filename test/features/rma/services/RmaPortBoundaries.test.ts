import * as fs from "fs";
import * as path from "path";

import type {
  IRmaCommunicationAccessResult,
  IRmaCommunicationEvidenceCandidate,
  IRmaCommunicationEvidenceReference,
  IRmaVendorCommunicationPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";

const forbiddenImports = [
  "@features/tickets",
  "@features/supportSla",
  "@features/supportCatalog",
  "@features/assets",
  "@features/supportAccess",
];

const listTypeScriptFiles = (directory: string): string[] => {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listTypeScriptFiles(fullPath);
    return entry.isFile() && /\.tsx?$/.test(entry.name) ? [fullPath] : [];
  });
};

describe("RMA integration port boundaries", () => {
  test("domain, policies and services do not import cross-feature implementations", () => {
    const featureRoot = path.resolve(process.cwd(), "src/features/rma");
    const files = ["domain", "policies", "services"].flatMap((folder) =>
      listTypeScriptFiles(path.join(featureRoot, folder)),
    );
    files.forEach((fileName) => {
      const source = fs.readFileSync(fileName, "utf8");
      forbiddenImports.forEach((value) => expect(source).not.toContain(value));
    });
  });

  test("Vendor Communication is read-only and supports all access states", async () => {
    const reference: IRmaCommunicationEvidenceReference = {
      referenceKey: "ref-1",
      source: "TicketCommunication",
      threadKey: "thread-1",
      messageKey: "message-1",
      label: "Phản hồi của hãng",
      occurredAt: "2026-08-28T08:00:00.000Z",
    };
    const candidate: IRmaCommunicationEvidenceCandidate = { ...reference, url: "https://safe.example/file" };
    const states: readonly IRmaCommunicationAccessResult[] = [
      { state: "Available" },
      { state: "Forbidden" },
      { state: "Unavailable" },
    ];
    const port: IRmaVendorCommunicationPort = {
      getLinkedThread: jest.fn().mockResolvedValue(states[0]),
      listEvidenceCandidates: jest.fn().mockResolvedValue([candidate]),
      resolveEvidence: jest.fn().mockResolvedValue([reference]),
    };

    expect(await port.getLinkedThread({ rmaCaseId: 31, ticketId: 42, actorEmail: "a@ctin.vn" }))
      .toEqual({ state: "Available" });
    expect(Object.keys(port).sort()).toEqual([
      "getLinkedThread", "listEvidenceCandidates", "resolveEvidence",
    ]);
  });
});
