import assert from "node:assert/strict";
import test from "node:test";
import { loadBridgeConfig } from "../config/bridge-config.mjs";

test("bridge defaults to the port used by TSS_INTAKE_BRIDGE_URL", () => {
  const original = process.env.TSS_INTAKE_BRIDGE_PORT;
  try {
    delete process.env.TSS_INTAKE_BRIDGE_PORT;
    assert.equal(loadBridgeConfig().port, 3301);
  } finally {
    if (original === undefined) delete process.env.TSS_INTAKE_BRIDGE_PORT;
    else process.env.TSS_INTAKE_BRIDGE_PORT = original;
  }
});

test("explicit bridge port remains configurable", () => {
  const original = process.env.TSS_INTAKE_BRIDGE_PORT;
  try {
    process.env.TSS_INTAKE_BRIDGE_PORT = "3310";
    assert.equal(loadBridgeConfig().port, 3310);
  } finally {
    if (original === undefined) delete process.env.TSS_INTAKE_BRIDGE_PORT;
    else process.env.TSS_INTAKE_BRIDGE_PORT = original;
  }
});
