const migration = require("../../../../.docs/knowledge/sharepoint/INT/email/migrate-intake-duplicate-of-intake-lookup.js");

export {};

const intakeId = "47248d03-bb98-4125-9416-0236479c45e5";
const schemaWithoutField = () => ({
  intakeList: { id: intakeId, title: "TSS_IntakeRequests", baseTemplate: 100 },
  field: undefined,
});
const matchingSchema = () => ({
  ...schemaWithoutField(),
  field: {
    internalName: "DuplicateOfIntake",
    typeAsString: "Lookup",
    required: false,
    indexed: true,
    enforceUniqueValues: false,
    lookupListId: intakeId,
    lookupField: "IntakeCode",
  },
});
const jsonResponse = (payload: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(payload),
});

describe("Intake DuplicateOfIntake lookup migration", () => {
  it("uses TestSite then ho-tro-ky-thuat by default", async () => {
    const seen: string[] = [];
    const result = await migration.migrateIntakeDuplicateOfIntakeLookup({
      clientFactory: (siteUrl: string) => {
        seen.push(siteUrl);
        return { readSchema: async () => matchingSchema(), createField: jest.fn(), probeLookupQuery: jest.fn() };
      },
    });

    expect(seen).toEqual([
      "https://ctinhn.sharepoint.com/sites/TestSite",
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
    ]);
    expect(result.results).toHaveLength(2);
  });

  it("pins the self-lookup contract used by the application query", () => {
    expect(migration.DUPLICATE_OF_INTAKE_FIELD).toEqual({
      internalName: "DuplicateOfIntake",
      typeAsString: "Lookup",
      required: false,
      indexed: true,
      enforceUniqueValues: false,
      lookupListTitle: "TSS_IntakeRequests",
      lookupField: "IntakeCode",
    });
    expect(migration.fieldSchemaXml(intakeId)).toContain(`List="{${intakeId}}"`);
    expect(migration.fieldSchemaXml(intakeId)).toContain('ShowField="IntakeCode"');
    expect(migration.fieldSchemaXml(intakeId)).toContain('StaticName="DuplicateOfIntake"');
  });

  it("plans one additive field and fails closed for incompatible metadata", () => {
    expect(migration.buildMigrationPlan(schemaWithoutField())).toEqual({ createField: true, conflicts: [] });
    expect(migration.buildMigrationPlan(matchingSchema())).toEqual({ createField: false, conflicts: [] });
    expect(migration.buildMigrationPlan({
      ...matchingSchema(),
      field: { ...matchingSchema().field, lookupListId: "wrong", indexed: false },
    }).conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ property: "indexed", expected: true, actual: false }),
      expect.objectContaining({ property: "lookupListId", expected: intakeId, actual: "wrong" }),
    ]));
    expect(migration.buildMigrationPlan({
      ...matchingSchema(),
      field: { ...matchingSchema().field, internalName: "Y_x00ea_u_x0020_c_x1ea7_u_x0020_0" },
    }).conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ property: "internalName", expected: "DuplicateOfIntake" }),
    ]));
  });

  it("reads a missing field through the filtered collection and probes the expanded lookup", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("getbytitle('TSS_IntakeRequests')?$select")) {
        return jsonResponse({ Id: intakeId, Title: "TSS_IntakeRequests", BaseTemplate: 100 });
      }
      if (url.includes("/fields/getbyinternalnameortitle('DuplicateOfIntake')")) {
        return jsonResponse({
          "odata.error": {
            code: "-2147024809, System.ArgumentException",
            message: { value: "Cột 'DuplicateOfIntake' không tồn tại." },
          },
        }, 400);
      }
      return jsonResponse({ value: [] });
    });
    const client = migration.createSharePointClient({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      fetchImpl,
    });
    await expect(client.readSchema()).resolves.toEqual(schemaWithoutField());
    await client.probeLookupQuery();
    const urls = fetchImpl.mock.calls.map(([url]: [string]) => url);
    expect(urls).toEqual(expect.arrayContaining([
      expect.stringContaining("/fields/getbyinternalnameortitle('DuplicateOfIntake')"),
      expect.stringContaining("$select=Id,DuplicateOfIntake/Id,DuplicateOfIntake/IntakeCode&$expand=DuplicateOfIntake"),
    ]));
  });

  it("sends the typed XmlSchemaFieldCreationInformation payload", async () => {
    const fetchImpl = jest.fn(async (url: string, init: any) => {
      if (url.endsWith("/contextinfo")) return jsonResponse({ FormDigestValue: "digest" });
      return jsonResponse({ value: [] });
    });
    const client = migration.createSharePointClient({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      fetchImpl,
    });
    await client.createField(intakeId);
    const createCall = fetchImpl.mock.calls.find(([url]: [string]) => url.includes("/fields/CreateFieldAsXml"));
    expect(createCall).toBeDefined();
    expect(createCall[1].headers["Content-Type"]).toBe("application/json;odata=verbose");
    const body = JSON.parse(createCall[1].body);
    expect(body.parameters.__metadata.type).toBe("SP.XmlSchemaFieldCreationInformation");
    expect(body.parameters.Options).toBe(8);
    expect(body.parameters.SchemaXml).toContain('List="{' + intakeId + '}"');
  });

  it("is dry-run by default and creates, verifies, and probes only after confirmation", async () => {
    let schema = schemaWithoutField();
    const client = {
      readSchema: jest.fn(async () => schema),
      createField: jest.fn(async (lookupListId: string) => {
        expect(lookupListId).toBe(intakeId);
        schema = matchingSchema();
      }),
      probeLookupQuery: jest.fn(async () => ({ succeeded: true, itemCount: 1 })),
    };
    await expect(migration.migrateIntakeDuplicateOfIntakeLookup({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      client,
    })).resolves.toMatchObject({
      applied: false,
      results: [{ plan: { createField: true } }],
    });
    expect(client.createField).not.toHaveBeenCalled();
    await expect(migration.migrateIntakeDuplicateOfIntakeLookup({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      apply: true,
      confirm: "WRONG",
      client,
    }))
      .rejects.toThrow("INTAKE_DUPLICATE_OF_INTAKE_LOOKUP_SCHEMA_CONFIRMATION_REQUIRED");
    await expect(migration.migrateIntakeDuplicateOfIntakeLookup({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      client,
    })).resolves.toMatchObject({
      applied: true,
      results: [{
        verificationPlan: { createField: false, conflicts: [] },
        probe: { succeeded: true, itemCount: 1 },
      }],
    });
    expect(client.createField).toHaveBeenCalledTimes(1);
    expect(client.probeLookupQuery).toHaveBeenCalledTimes(1);
  });
});
