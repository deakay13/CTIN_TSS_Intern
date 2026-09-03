import * as fs from "fs";
import * as path from "path";
import Ajv from "ajv";

interface IFlowFixture {
  readonly name: string;
  readonly schema: "command" | "ingest";
  readonly input: Record<string, unknown>;
  readonly result: Record<string, unknown>;
  readonly expected: { readonly messageKey: string | null; readonly threadKey: string | null; readonly disposition: string };
}

describe("Ticket Communication sanitized Flow fixtures", () => {
  it("validates the required UAT matrix against versioned input and result schemas", () => {
    const readJson = (file: string) => JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), "utf8"));
    const ajv = new Ajv({ allErrors: true, strict: false });
    ajv.addFormat("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    ajv.addFormat("date-time", (value: string) => !Number.isNaN(Date.parse(value)));
    const validators = {
      command: ajv.compile(readJson("docs/integrations/tkt-communication-command.schema.json")),
      ingest: ajv.compile(readJson("docs/integrations/tkt-communication-ingest.schema.json")),
      result: ajv.compile(readJson("docs/integrations/tkt-communication-result.schema.json")),
    };
    const fixtures = readJson("docs/integrations/fixtures/tkt-communication/flow-contract-fixtures.json") as { cases: IFlowFixture[] };
    expect(fixtures.cases.map((item) => item.name)).toEqual(expect.arrayContaining([
      "customer-outbound", "cisco-outbound", "hpe-outbound", "ciena-outbound", "duplicate-inbound",
      "ambiguous-inbound", "auto-reply-suppressed", "large-attachment", "archive-failure",
    ]));

    fixtures.cases.forEach((fixture) => {
      expect(validators[fixture.schema](fixture.input)).toBe(true);
      expect(validators.result(fixture.result)).toBe(true);
      expect(fixture.expected.disposition).toBeTruthy();
      if (fixture.result.messageKey) expect(fixture.expected.messageKey).toBe(fixture.result.messageKey);
    });
  });
});
