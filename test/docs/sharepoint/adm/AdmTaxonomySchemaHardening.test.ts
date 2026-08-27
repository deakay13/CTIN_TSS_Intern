// eslint-disable-next-line @typescript-eslint/no-var-requires
const hardening = require("../../../../.docs/knowledge/sharepoint/ADM/taxonomy/harden-adm-domain-specialization-schema.js");
const fs = require("fs");
const path = require("path");

export {};

type StateField = {
  internalName: string;
  typeAsString: string;
  required: boolean;
  indexed: boolean;
};

type StateItem = {
  id: number;
  title: string;
};

type StateList = {
  id: string;
  title: string;
  baseTemplate: number;
  itemCount: number;
  fields: StateField[];
  items: StateItem[];
};

type HardeningState = {
  lists: StateList[];
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const createWarningState = (): HardeningState => ({
  lists: [
    {
      id: "00000000-0000-0000-0000-000000000001",
      title: "TSS_Domains",
      baseTemplate: 100,
      itemCount: 1,
      fields: [
        { internalName: "Title", typeAsString: "Text", required: false, indexed: true },
        { internalName: "IsActive", typeAsString: "Boolean", required: true, indexed: false },
      ],
      items: [{ id: 1, title: "Hạ tầng Hệ thống" }],
    },
    {
      id: "00000000-0000-0000-0000-000000000002",
      title: "TSS_Specializations",
      baseTemplate: 100,
      itemCount: 1,
      fields: [
        { internalName: "Title", typeAsString: "Text", required: false, indexed: true },
        { internalName: "DomainId", typeAsString: "Lookup", required: true, indexed: false },
        { internalName: "IsActive", typeAsString: "Boolean", required: true, indexed: false },
      ],
      items: [{ id: 2, title: "Máy chủ và Hệ điều hành" }],
    },
    {
      id: "00000000-0000-0000-0000-000000000003",
      title: "TSS_Technologies",
      baseTemplate: 100,
      itemCount: 1,
      fields: [
        { internalName: "Title", typeAsString: "Text", required: false, indexed: false },
        { internalName: "SpecializationId", typeAsString: "Lookup", required: true, indexed: false },
        { internalName: "SortOrder", typeAsString: "Number", required: false, indexed: false },
        { internalName: "IsActive", typeAsString: "Boolean", required: true, indexed: false },
      ],
      items: [{ id: 3, title: "Linux" }],
    },
  ],
});

const createCompliantState = (): HardeningState => {
  const state = createWarningState();
  state.lists.forEach((list) => {
    list.fields.forEach((field) => {
      const checks = hardening.HARDENING_CHECKS.filter((check: any) => (
        check.listTitle === list.title && check.fieldName === field.internalName
      ));
      checks.forEach((check: any) => {
        if (check.property === "Required") field.required = true;
        if (check.property === "Indexed") field.indexed = true;
      });
    });
  });
  return state;
};

const jsonResponse = (value: unknown) => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(value),
});

describe("ADM taxonomy schema hardening contract", () => {
  test("pins the separate migration and exact ten approved property checks", () => {
    expect(hardening.HARDENING_ID).toBe("20260825-adm-domain-specialization-hardening-v1");
    expect(hardening.SITE_TARGETS.production.applyConfirmation)
      .toBe("HARDEN_20260825_ADM_DOMAIN_SPECIALIZATION_V1");
    expect(hardening.SITE_TARGETS.test.applyConfirmation)
      .toBe("HARDEN_20260825_ADM_DOMAIN_SPECIALIZATION_TESTSITE_V1");

    expect(hardening.HARDENING_CHECKS.map((check: any) => (
      `${check.listTitle}.${check.fieldName}.${check.property}`
    ))).toEqual([
      "TSS_Domains.Title.Required",
      "TSS_Specializations.Title.Required",
      "TSS_Technologies.Title.Required",
      "TSS_Domains.IsActive.Indexed",
      "TSS_Specializations.DomainId.Indexed",
      "TSS_Specializations.IsActive.Indexed",
      "TSS_Technologies.Title.Indexed",
      "TSS_Technologies.SpecializationId.Indexed",
      "TSS_Technologies.SortOrder.Indexed",
      "TSS_Technologies.IsActive.Indexed",
    ]);
    expect(JSON.stringify(hardening.HARDENING_CHECKS)).not.toMatch(/EmployeeCapabilities|TeamScopes|Tickets/);
  });

  test("plans exactly the ten missing property updates", () => {
    const plan = hardening.buildHardeningPlan(createWarningState());

    expect(plan.conflicts).toEqual([]);
    expect(plan.operations).toHaveLength(10);
    expect(plan.operations.map((operation: any) => (
      `${operation.listTitle}.${operation.fieldName}.${operation.property}`
    ))).toEqual(hardening.HARDENING_CHECKS.map((check: any) => (
      `${check.listTitle}.${check.fieldName}.${check.property}`
    )));
    expect(hardening.isPlanEmpty(plan)).toBe(false);
  });

  test("blocks required hardening when a populated list has blank titles", () => {
    const state = createWarningState();
    state.lists[0].items[0].title = "   ";

    const plan = hardening.buildHardeningPlan(state);

    expect(plan.conflicts).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Domains",
      fieldName: "Title",
      property: "Required",
      reason: "blank-title-values",
      itemIds: [1],
    }));
    expect(plan.operations).not.toContainEqual(expect.objectContaining({
      listTitle: "TSS_Domains",
      fieldName: "Title",
      property: "Required",
    }));
  });

  test("blocks writes when the title read-back count is not a complete snapshot", () => {
    const state = createWarningState();
    state.lists[2].itemCount = 2;

    const plan = hardening.buildHardeningPlan(state);

    expect(plan.conflicts).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Technologies",
      fieldName: "Title",
      property: "Required",
      reason: "title-audit-count-mismatch",
      expected: 2,
      actual: 1,
    }));
  });

  test("reports missing lists, fields, and incompatible field types without creating them", () => {
    const state = createWarningState();
    state.lists.shift();
    state.lists[0].fields = state.lists[0].fields.filter((field) => field.internalName !== "DomainId");
    state.lists[1].fields.find((field) => field.internalName === "SortOrder")!.typeAsString = "Text";

    const plan = hardening.buildHardeningPlan(state);

    expect(plan.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ listTitle: "TSS_Domains", reason: "missing-list" }),
      expect.objectContaining({ listTitle: "TSS_Specializations", fieldName: "DomainId", reason: "missing-field" }),
      expect.objectContaining({ listTitle: "TSS_Technologies", fieldName: "SortOrder", reason: "field-type-mismatch" }),
    ]));
    expect(JSON.stringify(plan)).not.toMatch(/create-list|create-field/i);
  });

  test("is a no-op for a compliant schema", () => {
    const plan = hardening.buildHardeningPlan(createCompliantState());

    expect(plan).toMatchObject({ operations: [], conflicts: [] });
    expect(hardening.isPlanEmpty(plan)).toBe(true);
  });
});

describe("ADM taxonomy schema hardening execution", () => {
  test("dry-run reads list, field, and title metadata using GET only", async () => {
    const state = createWarningState();
    const byTitle = new Map(state.lists.map((list) => [list.title, list]));
    const fetchImpl = jest.fn(async (url: string) => {
      const title = /getbytitle\('([^']+)'\)/i.exec(url)?.[1];
      if (!title) throw new Error(`Unexpected URL: ${url}`);
      const list = byTitle.get(title)!;
      if (url.includes("/fields?")) {
        return jsonResponse({ value: list.fields.map((field) => ({
          InternalName: field.internalName,
          TypeAsString: field.typeAsString,
          Required: field.required,
          Indexed: field.indexed,
        })) });
      }
      if (url.includes("/items?")) {
        return jsonResponse({ value: list.items.map((item) => ({ Id: item.id, Title: item.title })) });
      }
      return jsonResponse({ Id: list.id, Title: list.title, BaseTemplate: list.baseTemplate, ItemCount: list.itemCount });
    });

    const result = await hardening.hardenAdmDomainSpecializationSchema({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    });

    expect(result).toMatchObject({ applied: false, dryRun: true, stopped: false });
    expect(result.plan.operations).toHaveLength(10);
    const calls = fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls).toHaveLength(9);
    expect(calls.every(([, init]) => init.method === "GET")).toBe(true);
    expect(calls.filter(([url]) => url.includes("/items?")).every(([url]) => (
      url.includes("$select=Id,Title") && url.includes("$top=200")
    ))).toBe(true);
  });

  test("requires the target-specific confirmation before reading or writing", async () => {
    const fetchImpl = jest.fn();

    await expect(hardening.hardenAdmDomainSpecializationSchema({
      target: "test",
      apply: true,
      confirm: "HARDEN_20260825_ADM_DOMAIN_SPECIALIZATION_V1",
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("ADM_TAXONOMY_HARDENING_CONFIRMATION_REQUIRED");

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("updates one approved field property with a request digest and MERGE", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.endsWith("/_api/contextinfo")) {
        return jsonResponse({ GetContextWebInformation: { FormDigestValue: "digest-value" } });
      }
      return { ok: true, status: 204, text: async () => "" };
    });
    const client = hardening.createSharePointClient({
      fetchImpl,
      siteUrl: hardening.SITE_TARGETS.production.siteUrl,
    });

    await client.updateField("TSS_Domains", "Title", "Required", true);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [, writeInit] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(writeInit).toMatchObject({ method: "POST", body: JSON.stringify({ Required: true }) });
    expect(writeInit.headers).toMatchObject({
      "X-RequestDigest": "digest-value",
      "X-HTTP-Method": "MERGE",
      "IF-MATCH": "*",
    });
  });

  test("applies required checks before indexes and verifies a no-op", async () => {
    const state = createWarningState();
    const calls: string[] = [];
    const client = {
      readState: jest.fn(async () => clone(state)),
      updateField: jest.fn(async (listTitle: string, fieldName: string, property: string) => {
        calls.push(`${listTitle}.${fieldName}.${property}`);
        const field = state.lists.find((list) => list.title === listTitle)!
          .fields.find((candidate) => candidate.internalName === fieldName)!;
        if (property === "Required") field.required = true;
        if (property === "Indexed") field.indexed = true;
      }),
    };

    const result = await hardening.hardenAdmDomainSpecializationSchema({
      apply: true,
      confirm: "HARDEN_20260825_ADM_DOMAIN_SPECIALIZATION_V1",
      origin: "https://ctinhn.sharepoint.com",
      client,
    });

    expect(calls).toEqual(hardening.HARDENING_CHECKS.map((check: any) => (
      `${check.listTitle}.${check.fieldName}.${check.property}`
    )));
    expect(result).toMatchObject({
      applied: true,
      dryRun: false,
      stopped: false,
      verification: { compliant: true, remainingOperations: 0, conflicts: 0 },
    });
  });

  test("does not write any field when preflight has one conflict", async () => {
    const state = createWarningState();
    state.lists[0].items[0].title = "";
    const client = {
      readState: jest.fn(async () => clone(state)),
      updateField: jest.fn(),
    };

    await expect(hardening.hardenAdmDomainSpecializationSchema({
      apply: true,
      confirm: "HARDEN_20260825_ADM_DOMAIN_SPECIALIZATION_V1",
      origin: "https://ctinhn.sharepoint.com",
      client,
    })).rejects.toThrow("ADM_TAXONOMY_HARDENING_CONFLICT");

    expect(client.updateField).not.toHaveBeenCalled();
  });
});

describe("ADM taxonomy schema hardening operator documentation", () => {
  test("documents the confirmed manual completion and preserves the helper runbook", () => {
    const operatorReadme = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "sharepoint", "ADM", "taxonomy", "README.md"
    ), "utf8");
    const taskSummary = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "chat", "adm-domain-specialization", "summary.md"
    ), "utf8");

    expect(operatorReadme).toContain("await hardenAdmDomainSpecializationSchema();");
    expect(operatorReadme).toContain("HARDEN_20260825_ADM_DOMAIN_SPECIALIZATION_V1");
    expect(operatorReadme).toContain("title-audit-count-mismatch");
    expect(taskSummary.toLowerCase()).toContain("helper hardening");
    expect(taskSummary.toLowerCase()).toContain("người dùng xác nhận");
  });
});
