import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { buildProtocolDefinition } from "./protocolBuilder.js";
import type { ProtocolModel } from "./protocolModel.js";
import { loadProtocolSources } from "./sourceLoader.js";

const root = path.resolve("../..");
let model: ProtocolModel;

beforeAll(async () => {
  model = buildProtocolDefinition(await loadProtocolSources(root));
});

function schema(name: string) {
  return model.schemas.find(s => s.name === name)!;
}

describe("license.planService", () => {
  it("keeps trial status independent of plan display", () => {
    const query = model.methods.find(m => m.name === "license.getTrialStatus")!;
    const display = model.methods.find(m => m.name === "license.getCurrentPlan")!;
    expect(query).toMatchObject({
      methodId: 0x1909, bitOffset: 8, encodings: ["json"],
      request: { type: "Empty" }, response: { type: "GetTrialStatusResult" },
      capabilities: ["license.planService"], errors: display.errors
    });
    expect(schema("LicensePlanServiceCapabilities").fields.at(-1)).toMatchObject({
      fieldId: 4, name: "supportsTrialStatusQuery", type: "bool", required: false
    });
    const fields = schema("GetTrialStatusResult").fields;
    expect(fields.map(f => f.name)).toEqual([
      "maxClaims", "claimedCount", "remainingClaims", "status",
      "latestTrialStatus", "trialPlan", "activeTrial", "evaluatedAt"
    ]);
    expect(fields.every(f => f.required)).toBe(true);
    expect(fields.filter(f => f.nullable).map(f => f.fieldId)).toEqual([5, 6, 7]);
    expect(fields[3].enumValues).toEqual([
      "ACTIVE", "EXHAUSTED", "UNAVAILABLE", "PLAN_ALREADY_ACTIVE", "WORKSPACE_REQUIRED", "AVAILABLE"
    ]);
    expect(fields[4].enumValues).toEqual(["ACTIVE", "EXPIRED", "REVOKED"]);
  });

  it.each([
    ["ApplyTrialResult", [2], ["1:outcome", "3:credentialPending"]],
    ["GetCurrentPlanResult", [1, 6], ["2:planCode", "3:planName", "4:effectiveAt", "5:expiresAt", "7:evaluatedAt"]],
    ["LicensePlanSummary", [1], ["2:planCode", "3:planName", "4:effectiveAt", "5:expiresAt"]]
  ] as const)("reserves removed field IDs in %s", (name, retired, kept) => {
    const type = schema(name);
    expect(type.retiredFieldIds).toEqual(retired);
    expect(type.fields.map(f => f.fieldId + ":" + f.name)).toEqual(kept);
    expect(type.fields.every(f => f.required)).toBe(true);
  });

  it("retains the historical rejection without exposing it to new callers", () => {
    const old = "LICENSE_TRIAL_ALREADY_USED";
    expect(model.errors.find(e => e.name === old)).toMatchObject({ code: 0x7006, status: "deprecated" });
    expect(model.methods.some(m => m.errors.includes(old))).toBe(false);
    const apply = model.methods.find(m => m.name === "license.applyTrial")!;
    for (const [name, code] of [
      ["LICENSE_TRIAL_EXHAUSTED", 0x700a],
      ["LICENSE_PLAN_ALREADY_ACTIVE", 0x700b],
      ["LICENSE_ENTITLEMENT_CONFLICT", 0x700c]
    ] as const) {
      expect(apply.errors).toContain(name);
      expect(model.errors.find(e => e.name === name)).toMatchObject({ code, retryable: false });
    }
  });

  it("checks conformance replies against their own request, including concurrent calls", async () => {
    const dir = path.join(root, "conformance/cases/license");
    const methods = model.methods.filter(m => m.capabilities.includes("license.planService"));
    const covered = new Set<string>();
    for (const file of await readdir(dir)) {
      if (!file.endsWith(".yaml")) continue;
      const fixture = parse(await readFile(path.join(dir, file), "utf8"));
      for (const { steps } of fixture.scenarios ?? [fixture]) {
        const calls = new Map<string, { method: string; id: number; params?: unknown }>();
        for (const step of steps) {
          if (step.jsonrpc?.op === "REQUEST") calls.set(step.id, step.jsonrpc.d);
          const call = calls.get(step.responseTo);
          const method = methods.find(m => m.name === call?.method);
          if (!call || !method) continue;
          const reply = step.expect.jsonrpc.d;
          expect(reply.id, file).toBe(call.id);
          if ("params" in call && JSON.stringify(call.params) !== "{}") {
            expect(reply.status, file).toEqual({ ok: false, code: 0x000a });
          }
          if (!reply.status.ok) {
            expect(reply, file).not.toHaveProperty("result");
            const error = model.errors.find(e => e.code === reply.status.code);
            expect(method.errors, file).toContain(error?.name);
            continue;
          }
          covered.add(method.name);
          checkResult(method.response.type, reply.result, file);
          if (method.name === "license.getTrialStatus") {
            const r = reply.result;
            expect(r.remainingClaims).toBe(r.maxClaims - r.claimedCount);
            expect(r.latestTrialStatus === null).toBe(r.claimedCount === 0);
            expect(r.activeTrial !== null).toBe(r.status === "ACTIVE");
            expect(r.latestTrialStatus === "ACTIVE").toBe(r.status === "ACTIVE");
            if (r.activeTrial) expect(r.activeTrial.expiresAt).toBeTypeOf("string");
          }
        }
      }
    }
    expect(covered).toEqual(new Set(methods.map(m => m.name)));
  });
});

// These response types contain only required fields, even when values are nullable.
function checkResult(type: string, result: Record<string, unknown>, file: string) {
  const fields = schema(type).fields;
  expect(Object.keys(result).sort(), file).toEqual(fields.map(f => f.name).sort());
  for (const field of fields) {
    const value = result[field.name];
    if (value === null) expect(field.nullable, file).toBe(true);
    else if (field.enumValues) expect(field.enumValues, file).toContain(value);
    else if (field.type === "bool") expect(value, file).toBeTypeOf("boolean");
    else if (field.type === "string") {
      expect(value, file).toBeTypeOf("string");
      expect((value as string).length).toBeGreaterThan(0);
      expect((value as string).length).toBeLessThanOrEqual(field.maxLength!);
    } else if (field.type.startsWith("uint")) {
      expect(Number.isInteger(value), file).toBe(true);
      expect(value).toBeGreaterThanOrEqual(field.min ?? 0);
      if (field.max !== undefined) expect(value).toBeLessThanOrEqual(field.max);
    } else checkResult(field.type, value as Record<string, unknown>, file);
  }
}
