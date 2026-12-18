import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildProtocolDefinition } from "./protocolBuilder.js";
import type { ProtocolModel } from "./protocolModel.js";
import { validateProtocolDefinition } from "./protocolValidator.js";
import { loadProtocolSources } from "./sourceLoader.js";

const capability = "system.scriptExecution";
const snapshot = "ScriptExecutionSnapshot";
const result = "ScriptExecutionResult";
let model: ProtocolModel;

beforeAll(async () => {
  const source = await loadProtocolSources(path.resolve("../.."));
  model = buildProtocolDefinition(source);
});

function fields(name: string) {
  return model.schemas.find(schema => schema.name === name)!.fields;
}

describe("system.scriptExecution registry to protocol", () => {
  it.each([
    ["getScriptExecutionCapabilities", 0x0305, 4, "Empty", "GetScriptExecutionCapabilitiesResult", []],
    ["createScriptExecution", 0x0306, 5, "CreateScriptExecutionParams", snapshot, ["INVALID_ARGUMENT", "BUSY", "CAPABILITY_LIMIT_EXCEEDED"]],
    ["getScriptExecution", 0x0307, 6, "ScriptExecutionRef", result, ["INVALID_ARGUMENT", "NOT_FOUND"]],
    ["cancelScriptExecution", 0x0308, 7, "ScriptExecutionRef", snapshot, ["INVALID_ARGUMENT", "NOT_FOUND", "INVALID_STATE"]]
  ] as const)("preserves the JSON-only %s binding and errors", (name, methodId, bitOffset, request, response, errors) => {
    const method = model.methods.find(m => m.name === `system.${name}`)!;
    expect(method).toMatchObject({
      domain: "system", methodId, bitOffset, request: { type: request }, response: { type: response }
    });
    expect(method.encodings).toEqual(["json"]);
    expect(method.capabilities).toEqual([capability]);
    expect(method.events).toEqual([]);
    expect([...method.errors].sort()).toEqual(["SUCCESS", "NOT_SUPPORTED", "PERMISSION_DENIED", ...errors].sort());
  });

  it("exposes only the six device policy fields and allows zero output", () => {
    const descriptor = "ScriptExecutionCapability";
    expect(model.capabilities.find(c => c.name === capability)).toMatchObject({
      capabilityId: 0x0302, domain: "system", type: "object", schema: descriptor
    });
    expect(fields("GetScriptExecutionCapabilitiesResult")).toMatchObject([
      { fieldId: 1, name: "capability", type: descriptor, required: true }
    ]);
    const limits = fields(descriptor);
    expect(limits.every(f => f.required)).toBe(true);
    expect(limits).toMatchObject([
      { fieldId: 1, name: "enabled", type: "bool" },
      { fieldId: 2, name: "interpreters", type: "array", array: { itemType: "string" } },
      { fieldId: 3, name: "maxScriptBytes", type: "uint32", min: 1 },
      { fieldId: 4, name: "maxOutputBytes", type: "uint32" },
      { fieldId: 5, name: "executionTimeLimitMs", type: "uint32", min: 1 },
      { fieldId: 6, name: "resultRetentionMs", type: "uint32", min: 1 }
    ]);
    expect(limits[3].min ?? 0).toBe(0);
  });

  it("uses the same task ID for create, lookup, cancellation and responses", () => {
    const id = { fieldId: 1, name: "executionId", type: "string", required: true, maxLength: 64 };
    expect(fields("CreateScriptExecutionParams")).toMatchObject([
      id,
      { fieldId: 2, name: "interpreter", type: "enum", required: true, enumValues: ["shell", "powershell"] },
      { fieldId: 3, name: "script", type: "string", required: true }
    ]);
    expect(fields("ScriptExecutionRef")).toMatchObject([id]);
    expect(fields(snapshot)[0]).toMatchObject(id);
  });

  it("keeps the five states distinct from cancellation intent and stop confirmation", () => {
    const [, state, cancel, exit, reason] = fields(snapshot);
    expect(state).toMatchObject({
      fieldId: 2, name: "state", type: "enum", required: true,
      enumValues: ["running", "succeeded", "failed", "timedOut", "canceled"]
    });
    expect(cancel).toMatchObject({ fieldId: 3, name: "cancelRequested", type: "bool", required: false, default: false });
    expect(exit).toMatchObject({ fieldId: 4, name: "exitCode", type: "int64", required: false });
    expect(reason).toMatchObject({
      fieldId: 5, name: "reason", type: "enum", required: false,
      enumValues: ["launchFailed", "launchUnconfirmed", "nonZeroExit", "executionError", "stopUnconfirmed"]
    });
  });

  it("adds optional output only to the flat polling result", () => {
    const shape = (name: string) => fields(name).map(({ description, ...field }) => field);
    expect(shape(snapshot)).toHaveLength(5);
    expect(shape(result).slice(0, 5)).toEqual(shape(snapshot));
    expect(fields(result).slice(5)).toMatchObject([
      { fieldId: 6, name: "stdout", type: "string", required: false },
      { fieldId: 7, name: "stderr", type: "string", required: false },
      { fieldId: 8, name: "truncated", type: "bool", required: false }
    ]);
  });

  it("rejects a result that reuses a snapshot field ID for stdout", () => {
    const broken = structuredClone(model);
    const output = broken.schemas.find(s => s.name === result)!.fields;
    output.find(f => f.name === "stdout")!.fieldId = 5;
    expect(() => validateProtocolDefinition(broken)).toThrow(/duplicate fieldId/);
  });

  it("rejects a capability descriptor missing from the protocol", () => {
    const broken = structuredClone(model);
    broken.capabilities.find(c => c.name === capability)!.schema = "MissingScriptExecutionCapability";
    expect(() => validateProtocolDefinition(broken)).toThrow(/missing type: MissingScriptExecutionCapability/);
  });
});
