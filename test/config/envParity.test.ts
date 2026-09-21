import * as fs from "fs";
import * as path from "path";

import { parse } from "dotenv";

const readEnv = (fileName: string): Record<string, string> =>
  parse(fs.readFileSync(path.resolve(process.cwd(), fileName), "utf8"));
const readEnvText = (fileName: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), fileName), "utf8");
const readProjectFile = (fileName: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), fileName), "utf8");

const MODULE_CONFIG_KEYS = {
  ADM: [
    "TSS_EMPLOYEES_LIST_TITLE",
    "TSS_SUPPORT_TEAMS_LIST_TITLE",
    "TSS_TEAM_MEMBERS_LIST_TITLE",
    "TSS_TEAM_SCOPES_LIST_TITLE",
    "TSS_PERMISSION_ACTIONS_LIST_TITLE",
    "TSS_PERMISSION_SETS_LIST_TITLE",
    "TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE",
  ],
  MDM: [
    "TSS_CUSTOMERS_LIST_TITLE",
    "TSS_PROJECTS_LIST_TITLE",
    "TSS_DEVICES_LIST_TITLE",
    "TSS_DEVICE_REPLACEMENTS_LIST_TITLE",
    "TSS_RMA_CASES_LIST_TITLE",
    "TSS_RMA_EVENTS_LIST_TITLE",
  ],
  SLA: [
    "TSS_SLA_DEFINITIONS_LIST_TITLE",
    "TSS_SLA_WARNINGS_LIST_TITLE",
    "TSS_BUSINESS_CALENDARS_LIST_TITLE",
    "TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE",
    "TSS_BUSINESS_CALENDAR_PERIODS_LIST_TITLE",
    "TSS_CALENDAR_EXCEPTIONS_LIST_TITLE",
    "TSS_BUSINESS_CALENDAR_PERIODS_CALENDAR_LOOKUP_FIELD",
    "TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE",
    "TSS_TICKET_SLA_LIST_TITLE",
    "TSS_TICKET_SLA_EVENTS_LIST_TITLE",
  ],
  FRM: [
    "TSS_FORM_TEMPLATES_LIST_TITLE",
    "TSS_FORM_FIELDS_LIST_TITLE",
    "TSS_FORM_RESPONSES_LIST_TITLE",
    "TSS_EMAIL_TEMPLATES_LIST_TITLE",
  ],
  TKT: [
    "TSS_TICKETS_LIST_TITLE",
    "TSS_TICKET_ACTIVITIES_LIST_TITLE",
    "TSS_TICKET_PARTICIPANTS_LIST_TITLE",
    "TSS_TICKET_COMM_THREADS_LIST_TITLE",
    "TSS_TICKET_COMM_MESSAGES_LIST_TITLE",
    "TSS_VENDOR_COMM_PROFILES_LIST_TITLE",
    "TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE",
    "TSS_TICKET_COMM_COMMAND_URL",
    "TSS_TICKET_COMM_COMMAND_RESOURCE",
    "TSS_CUSTOMER_COMM_MAILBOX",
    "TSS_EMAIL_SUGGESTIONS_LIST_TITLE",
  ],
  INT: [
    "TSS_INTAKE_REQUESTS_LIST_TITLE",
    "TSS_INTAKE_EMAIL_EXCLUSIONS_LIST_TITLE",

    "TSS_INTEGRATION_LOGS_LIST_TITLE",
    "TSS_NOTIFICATION_LOGS_LIST_TITLE",
  ],
  REP: [
    "TSS_REPORT_SAVED_VIEWS_LIST_TITLE",
    "TSS_REPORT_SUMMARY_LIST_TITLE",
    "TSS_REPORT_EXPORT_SYNC_ROW_LIMIT",
  ],
} as const;

const OBSOLETE_CONFIG_KEYS = [
  "TSS_USER_PREFERENCES_LIST_TITLE",
  "TSS_SUPPORT_ACCESS_LIST_TITLE",
  "TSS_SUPPORT_STAFF_SKILLS_LIST_TITLE",
  "TSS_SUPPORT_CATEGORIES_LIST_TITLE",
  "TSS_TICKET_COMMUNICATIONS_LIST_TITLE",
  "TSS_TICKET_ESCALATIONS_LIST_TITLE",
  "TSS_ON_CALL_ROTATIONS_LIST_TITLE",
] as const;

const REPLACED_CONFIG_KEYS = [
  "TSS_HRM_EMPLOYEE_DIRECTORY_LIST_TITLE",
  "TSS_SUPPORT_STAFF_LIST_TITLE",
  "TSS_SUPPORT_PROJECTS_LIST_TITLE",
  "TSS_SLA_POLICIES_LIST_TITLE",
  "TSS_ASSETS_LIST_TITLE",
  "TSS_TICKET_EVENTS_LIST_TITLE",
  "TSS_ASSET_RMA_CASES_LIST_TITLE",
] as const;

const expectedVars = [
  "TSS_ALLOW_MOCK_USER",
] as const;

const LEGACY_CONFIG_CONSUMERS = [
  "src/core/preferences/UserPreferenceRepository.ts",
  "src/features/supportAccess/repositories/SupportAccessRepository.ts",
  "src/features/supportCatalog/repositories/SupportCategoryRepository.ts",
  "src/features/onCall/repositories/OnCallRepository.ts",
  "test/__mocks__/envConfig.ts",
] as const;

const REPLACED_CONFIG_CONSUMERS = [
  "src/features/supportOrganization/repositories/SharePointSupportOrganizationRepository.ts",
  "src/features/tickets/repositories/TicketEventRepository.ts",
  "src/features/supportCatalog/repositories/SupportProjectRepository.ts",
  "src/features/supportCatalog/repositories/AssetRepository.ts",
  "src/features/supportSla/repositories/SlaPolicyRepository.ts",
  "src/features/assets/repositories/AssetRmaRepository.ts",
  "test/__mocks__/envConfig.ts",
] as const;

const CANONICAL_CONFIG_CONSUMERS = {
  "src/features/tickets/repositories/TicketEventRepository.ts":
    "ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE",
  "src/features/supportCatalog/repositories/SupportProjectQueryBuilder.ts":
    "ENV_TSS_PROJECTS_LIST_TITLE",
  "src/features/supportCatalog/repositories/AssetRepository.ts":
    "ENV_TSS_DEVICES_LIST_TITLE",
  "src/features/supportSla/repositories/SlaPolicyRepository.ts":
    "ENV_TSS_SLA_DEFINITIONS_LIST_TITLE",
  "src/features/assets/repositories/AssetRmaRepository.ts":
    "ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE",
} as const;

describe("environment configuration contract", () => {
  const production = readEnv(".env");
  const staging = readEnv(".env.staging");

  it("includes expected platform security variables in .env, .env.staging, and test/__mocks__/envConfig.ts", () => {
    const mockEnvContent = readProjectFile("test/__mocks__/envConfig.ts");
    expectedVars.forEach((key) => {
      expect(production).toHaveProperty(key);
      expect(staging).toHaveProperty(key);
      expect(mockEnvContent).toContain(`ENV_${key}`);
    });
  });

  it("keeps production and staging variable names in parity", () => {
    expect(Object.keys(staging).sort()).toEqual(Object.keys(production).sort());
  });

  it.each([".env", ".env.staging"])(
    "keeps feature variables inside ordered owner blocks in %s",
    (fileName) => {
      const content = readEnvText(fileName);
      const blocks = [
        ["ADM", "# === ADM — owner: Minh ==="],
        ["MDM", "# === MDM — owner: Khang ==="],
        ["SLA", "# === SLA — owner: Quyen ==="],
        ["FRM", "# === FRM — owner: Dat ==="],
        ["TKT", "# === TKT — owners: Minh / Dat ==="],
        ["INT", "# === INT — owner: Khang ==="],
        ["REP", "# === REP — owner: Quyen ==="],
      ] as const;
      const positions = blocks.map(([, marker]) => content.indexOf(marker));

      expect(positions.every((position) => position >= 0)).toBe(true);
      expect(positions).toEqual(positions.slice().sort((a, b) => a - b));

      blocks.forEach(([moduleName], index) => {
        const blockEnd = positions[index + 1] ?? content.length;
        MODULE_CONFIG_KEYS[moduleName].forEach((key) => {
          const keyPosition = content.indexOf(`${key}=`);
          expect(keyPosition).toBeGreaterThan(positions[index]);
          expect(keyPosition).toBeLessThan(blockEnd);
        });
      });
    },
  );

  it.each(Object.entries(MODULE_CONFIG_KEYS))(
    "predeclares the %s module contract in both environments",
    (_, keys) => {
      for (const key of keys) {
        expect(production).toHaveProperty(key);
        expect(staging).toHaveProperty(key);
      }
    },
  );

  it.each([".env", ".env.staging"])(
    "does not expose obsolete SharePoint List keys in %s",
    (fileName) => {
      const environment = readEnv(fileName);
      OBSOLETE_CONFIG_KEYS.forEach((key) => {
        expect(environment).not.toHaveProperty(key);
      });
    },
  );

  it.each([".env", ".env.staging"])(
    "uses the verified SharePoint site and List titles in %s",
    (fileName) => {
      const environment = readEnv(fileName);
      expect(environment).toMatchObject({
        TSS_TARGET_SITE_URL: fileName === ".env.staging"
          ? "https://ctinhn.sharepoint.com/sites/TestSite"
          : "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
        HRM_TARGET_SITE_URL: fileName === ".env.staging"
          ? "https://ctinhn.sharepoint.com/sites/TestSite"
          : "https://ctinhn.sharepoint.com/sites/quan-ly-nhan-su",
        EMPLOYEES_LIST_TITLE: "LST_Employees",
        DEPAMENTS_TITLES_LIST_TITLE: "LST_Departments",
        TSS_SEVERITY_LIST_TITLE: "TSS_Severity",
        TSS_TICKETS_LIST_TITLE: "TSS_Tickets",
        TSS_TICKET_ACTIVITIES_LIST_TITLE: "TSS_TicketActivities",
        TSS_RMA_CASES_LIST_TITLE: "TSS_RMACases",
        TSS_RMA_EVENTS_LIST_TITLE: "TSS_RMAEvents",
      });
    },
  );

  it("generates both RMA List exports", () => {
    const generatedSource = readProjectFile("src/config/EnvConfig.ts");

    expect(generatedSource).toContain("ENV_TSS_RMA_CASES_LIST_TITLE");
    expect(generatedSource).toContain("ENV_TSS_RMA_EVENTS_LIST_TITLE");
  });

  it.each(LEGACY_CONFIG_CONSUMERS)(
    "does not consume obsolete global List configuration in %s",
    (fileName) => {
      const content = readProjectFile(fileName);
      OBSOLETE_CONFIG_KEYS.forEach((key) => {
        expect(content).not.toContain(`ENV_${key}`);
      });
    },
  );

  it.each(REPLACED_CONFIG_CONSUMERS)(
    "does not consume a replaced List configuration in %s",
    (fileName) => {
      const content = readProjectFile(fileName);
      REPLACED_CONFIG_KEYS.forEach((key) => {
        expect(content).not.toContain(`ENV_${key}`);
      });
    },
  );

  it.each(Object.entries(CANONICAL_CONFIG_CONSUMERS))(
    "uses canonical List configuration in %s",
    (fileName, expectedExport) => {
      expect(readProjectFile(fileName)).toContain(expectedExport);
    },
  );
});
