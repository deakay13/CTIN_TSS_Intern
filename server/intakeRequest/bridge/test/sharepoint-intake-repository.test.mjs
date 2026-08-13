import assert from "node:assert/strict";
import test from "node:test";
import { SharePointIntakeRepository } from "../repositories/sharepoint-intake-repository.mjs";

test("SharePoint repository tạo IntakeCode từ Id SharePoint, không dùng Id TMS", async () => {
  const calls = [];
  const repository = new SharePointIntakeRepository({ listTitle: "TSS_IntakeRequests" });
  repository.entityType = "SP.Data.TSS_x005f_IntakeRequestsListItem";
  repository.api = async (path, options = {}) => {
    calls.push({ path, options, body: options.body ? JSON.parse(options.body) : undefined });
    if (options.headers?.["X-HTTP-Method"] === "MERGE") return {};
    return { Id: 742 };
  };

  const created = await repository.create({ Id: 999, ID: 998, IntakeCode: "INT-TMS-999", Subject: "Test" });
  assert.equal(created.Id, 742);
  assert.equal(created.IntakeCode, `INT-${new Date().getUTCFullYear()}-742`);
  assert.equal(calls[0].body.Id, undefined);
  assert.equal(calls[0].body.ID, undefined);
  assert.notEqual(calls[0].body.IntakeCode, "INT-TMS-999");
  assert.equal(calls[1].body.IntakeCode, `INT-${new Date().getUTCFullYear()}-742`);
});
