import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { emitProtocolDocs } from "./emitters/index.js";
import { buildProtocolDefinition, buildProtocolDefinitionRaw, writeProtocolDefinition } from "./protocolBuilder.js";
import { loadProtocolDocs, validateProtocolDocsConsistency } from "./protocolDocsValidator.js";
import { loadProtocolDefinition, loadProtocolDefinitionFromRaw } from "./protocolLoader.js";
import type { ProtocolModel } from "./protocolModel.js";
import { validateProtocolDefinition } from "./protocolValidator.js";
import { loadProtocolSources } from "./sourceLoader.js";
import { validateSpec } from "./validator.js";

const repoRoot = path.resolve("../..");

function cloneModel(model: ProtocolModel): ProtocolModel {
  return structuredClone(model);
}

async function loadCurrentProtocol(): Promise<ProtocolModel> {
  return loadProtocolDefinition(repoRoot);
}

describe("protocol definition loader", () => {
  it("loads and validates the current protocol definition", async () => {
    const model = await loadCurrentProtocol();
    expect(model.protocol.name).toBe("AXTP");
    expect(validateProtocolDefinition(model)).toContain(`[OK] contract/protocol/axtp.protocol.yaml: ${model.methods.length} methods checked`);
  });
});

describe("protocol source pipeline", () => {
  it("loads contract/registry/domain sources and builds a valid protocol definition", async () => {
    const sources = await loadProtocolSources(repoRoot);
    expect(validateSpec(sources)).toContain(`[OK] method_registry.yaml: ${sources.methods.length} methods checked`);
    expect(sources.methods.find((method) => method.name === "audio.setAlgorithmConfig")?.requestSchema).toBe("AudioSetAlgorithmConfigRequest");
    expect(sources.methods.find((method) => method.name === "audio.getAlgorithmCapabilities")?.responseSchema).toBe("AudioGetAlgorithmCapabilitiesResponse");
    const model = buildProtocolDefinition(sources);
    expect(model.methods.find((method) => method.name === "audio.getAlgorithmConfig")?.response.type).toBe("AudioAlgorithmConfig");
    expect(model.methods.find((method) => method.name === "audio.resetAlgorithmConfig")?.response.type).toBe("AudioSetAlgorithmConfigResponse");
    expect(validateProtocolDefinition(model)).toContain(`[OK] contract/protocol/axtp.protocol.yaml: ${model.methods.length} methods checked`);
  });

  it("registers sport configuration methods for multi-device app control", async () => {
    const sources = await loadProtocolSources(repoRoot);
    const methods = new Map(sources.methods.map((method) => [method.name, method]));
    for (const name of [
      "sport.getGoalShotWatermarkConfig",
      "sport.setGoalShotWatermarkConfig",
      "sport.getEventClipConfig",
      "sport.setEventClipConfig"
    ]) {
      expect(methods.get(name)).toBeDefined();
    }
    expect(methods.get("sport.getGoalShotWatermarkConfig")?.requestSchema).toBe("SportConfigTargetParams");
    expect(methods.get("sport.getGoalShotWatermarkConfig")?.responseSchema).toBe("SportGoalShotWatermarkConfig");
    expect(methods.get("sport.setGoalShotWatermarkConfig")?.requestSchema).toBe("SportSetGoalShotWatermarkConfigParams");
    expect(methods.get("sport.setGoalShotWatermarkConfig")?.responseSchema).toBe("Empty");
    expect(methods.get("sport.getEventClipConfig")?.requestSchema).toBe("SportConfigTargetParams");
    expect(methods.get("sport.getEventClipConfig")?.responseSchema).toBe("SportEventClipConfig");
    expect(methods.get("sport.setEventClipConfig")?.requestSchema).toBe("SportSetEventClipConfigParams");
    expect(methods.get("sport.setEventClipConfig")?.responseSchema).toBe("Empty");
  });

  it("advertises sport-specific configuration methods in event detection descriptors", async () => {
    const sources = await loadProtocolSources(repoRoot);
    const descriptor = sources.schemas.find((schema) => schema.name === "SportEventDetectionSportDescriptor");
    expect(descriptor).toBeDefined();
    const configMethods = descriptor?.fields.find((field) => field.name === "supportedConfigMethods");
    expect(configMethods).toMatchObject({
      type: "array",
      required: false,
      array: { itemType: "string" }
    });

    const registeredMethods = new Set(sources.methods.filter((method) => method.domain === "sport").map((method) => method.name));
    for (const name of [
      "sport.getGoalShotWatermarkConfig",
      "sport.setGoalShotWatermarkConfig",
      "sport.getEventClipConfig",
      "sport.setEventClipConfig"
    ]) {
      expect(registeredMethods.has(name)).toBe(true);
    }
  });

  it("rejects deprecated top-level domain YAML sources", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "axtp-legacy-domains-"));
    try {
      await mkdir(path.join(dir, "domains", "stream"), { recursive: true });
      await writeFile(path.join(dir, "domains", "stream", "domain.yaml"), "domain: stream\n", "utf8");
      await expect(loadProtocolSources(dir)).rejects.toThrow(/top-level domains\/ is deprecated/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("protocol definition validator", () => {
  it("rejects duplicate method ids", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.methods.push({ ...model.methods[0], name: "device.duplicate" });
    expect(() => validateProtocolDefinition(model)).toThrow(/duplicate methodId/);
  });

  it("rejects duplicate event ids", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.events.push({ ...model.events[0], name: "display.duplicateChanged" });
    expect(() => validateProtocolDefinition(model)).toThrow(/duplicate eventId/);
  });

  it("rejects non-contiguous method bitOffset values in the same domain", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    const maxAudioBitOffset = Math.max(...model.methods.filter((method) => method.domain === "audio").map((method) => method.bitOffset));
    model.methods.find((method) => method.name === "audio.resetAlgorithmConfig")!.bitOffset = maxAudioBitOffset + 2;
    expect(() => validateProtocolDefinition(model)).toThrow(/bitOffset must be contiguous from 0/);
  });

  it("rejects non-contiguous event bitOffset values in the same domain", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    const maxAudioBitOffset = Math.max(...model.events.filter((event) => event.domain === "audio").map((event) => event.bitOffset));
    model.events.find((event) => event.name === "audio.algorithmConfigChanged")!.bitOffset = maxAudioBitOffset + 2;
    expect(() => validateProtocolDefinition(model)).toThrow(/bitOffset must be contiguous from 0/);
  });

  it("rejects legacy stream header fields", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.stream.header.fields = [
      { name: "streamId", type: "uint32" },
      { name: "seq", type: "uint32" },
      { name: "position", type: "uint32" },
      { name: "chunkLength", type: "uint16" },
      { name: "flags", type: "uint16" }
    ];
    expect(() => validateProtocolDefinition(model)).toThrow(/legacy field: seq|STREAM header must contain/);
  });

  it("rejects stream headers that do not match streamId, seqId and cursor", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.stream.header.fields[2].type = "uint32";
    expect(() => validateProtocolDefinition(model)).toThrow(/STREAM header must be streamId:uint32, seqId:uint32, cursor:uint64/);
  });

  it("rejects protocol IR that does not declare network byte order", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.wire.byteOrder = "little-endian";
    expect(() => validateProtocolDefinition(model)).toThrow(/byte order must be big-endian/);
  });

  it("rejects old capability method mask derivation names", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "CapabilitySupportedMethodsResponse",
      kind: "object",
      fields: [{ fieldId: 0x01, name: "methodMasks", type: "bytes", required: true, derivedFrom: "methods.bitOffset" }]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/methods\[\]\.bitOffset/);
  });

  it("rejects non-Empty empty request or response types", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({ name: "AudioEmptyButNamedRequest", kind: "object", fields: [] });
    model.methods.find((method) => method.name === "audio.getAlgorithmConfig")!.request.type = "AudioEmptyButNamedRequest";
    expect(() => validateProtocolDefinition(model)).toThrow(/empty request must use Empty/);
  });

  it("rejects duplicate type field ids", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    const response = model.schemas.find((schema) => schema.name === "AudioSetAlgorithmConfigResponse")!;
    response.fields[1].fieldId = response.fields[0].fieldId;
    expect(() => validateProtocolDefinition(model)).toThrow(/duplicate fieldId/);
  });

  it("accepts a valid variants binding on an object field", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a", "b"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "VariantCarrier", b: "VariantCarrier" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).not.toThrow();
  });

  it("rejects variants on a non-object carrier field", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "string",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "VariantCarrier" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/with variants must use type object/);
  });

  it("rejects a variants discriminator without a matching sibling field", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "missing", mapping: { a: "VariantCarrier" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/variants\.discriminator must reference a sibling field/);
  });

  it("rejects a variants discriminator that is not a declared enum field", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "VariantCarrier" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/variants\.discriminator must reference an enum field with declared enum values/);
  });

  it("rejects a variants mapping key outside the declared enum values", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "VariantCarrier", c: "VariantCarrier" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/variants\.mapping key is not a declared enum value/);
  });

  it("rejects a variants mapping that does not cover all enum values", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a", "b"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "VariantCarrier" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/variants\.mapping must cover all enum values/);
  });

  it("rejects a variants mapping value without a registered schema", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "MissingVariantSchema" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/variants\.mapping references missing schema/);
  });

  it("rejects a variants mapping value that is not an object schema", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.schemas.push({ name: "NotAnObjectSchema", kind: "enum", fields: [] });
    model.schemas.push({
      name: "VariantCarrier",
      kind: "object",
      fields: [
        { fieldId: 0x01, name: "kind", type: "enum", required: true, enumValues: ["a"] },
        {
          fieldId: 0x02,
          name: "payload",
          type: "object",
          required: true,
          variants: { discriminator: "kind", mapping: { a: "NotAnObjectSchema" } }
        }
      ]
    });
    expect(() => validateProtocolDefinition(model)).toThrow(/variants\.mapping references non-object schema/);
  });

  it("rejects error categories outside their code range", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.errors.find((error) => error.name === "FW_VERIFY_FAILED")!.category = "stream";
    expect(() => validateProtocolDefinition(model)).toThrow(/category must be firmware/);
  });

  it("rejects profile capabilities not defined by profile meta spec", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    (model.raw as any).profiles[0].requiredCapabilities = ["device.info"];
    expect(() => validateProtocolDefinition(model)).toThrow(/requiredCapabilities is not defined/);
  });

  it("rejects profile frame profiles not backed by transports", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.profiles.find((profile) => profile.name === "AXTP-MVP")!.frameProfiles.push("UNUSED_FRAME");
    model.frameProfiles.push({ name: "UNUSED_FRAME", l1: "STANDARD_L1", l2: "STANDARD_L2" });
    expect(() => validateProtocolDefinition(model)).toThrow(/not used by transportProfiles/);
  });

  it("rejects compact frame profiles in current protocol ir", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.frameProfiles.push({ name: "COMPACT_FRAME", l1: "COMPACT_L1", l2: "COMPACT_L2" });
    expect(() => validateProtocolDefinition(model)).toThrow(/COMPACT_FRAME/);
  });

  it("rejects invalid websocket unframed json transport capabilities", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    const transport = model.transports.find((item) => item.name === "AXTP-WS-JSON")!;
    transport.supportsStream = true;
    expect(() => validateProtocolDefinition(model)).toThrow(/must not support CONTROL or STREAM/);
  });

  it("rejects hid-64 profile references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.profiles.find((profile) => profile.name === "AXTP-MVP-HID")!.transportProfiles = ["AXTP-HID-64"];
    expect(() => validateProtocolDefinition(model)).toThrow(/AXTP-USB-HID/);
  });

  it("rejects missing method type references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    const method = model.methods.find((item) => item.name === "audio.setAlgorithmConfig")!;
    method.request.type = "MissingRequest";
    expect(() => validateProtocolDefinition(model)).toThrow(/missing type: MissingRequest/);
  });

  it("rejects missing method error references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.methods.find((item) => item.name === "audio.setAlgorithmConfig")!.errors.push("MISSING_ERROR");
    expect(() => validateProtocolDefinition(model)).toThrow(/missing error: MISSING_ERROR/);
  });

  it("rejects missing method event references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.methods.find((item) => item.name === "audio.setAlgorithmConfig")!.events.push("audio.missingEvent");
    expect(() => validateProtocolDefinition(model)).toThrow(/missing event: audio.missingEvent/);
  });

  it("rejects missing profile method references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.profiles.find((item) => item.name === "AXTP-MVP")!.requiredMethods.push("missing.method");
    expect(() => validateProtocolDefinition(model)).toThrow(/missing method: missing.method/);
  });

  it("rejects missing profile event references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.profiles.find((item) => item.name === "AXTP-MVP")!.requiredEvents.push("missing.event");
    expect(() => validateProtocolDefinition(model)).toThrow(/missing event: missing.event/);
  });

  it("rejects missing profile error references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.profiles.find((item) => item.name === "AXTP-MVP")!.requiredErrors.push("MISSING_ERROR");
    expect(() => validateProtocolDefinition(model)).toThrow(/missing error: MISSING_ERROR/);
  });

  it("rejects missing profile transport references", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    model.profiles.find((item) => item.name === "AXTP-MVP")!.transportProfiles.push("AXTP-MISSING");
    expect(() => validateProtocolDefinition(model)).toThrow(/missing transport: AXTP-MISSING/);
  });

  it("rejects forbidden legacy protocol definition fields", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    (model.raw as any).methods[0].bitmapId = 1;
    expect(() => validateProtocolDefinition(model)).toThrow(/forbidden legacy Protocol Definition field: bitmapId/);

    const requestsModel = cloneModel(await loadCurrentProtocol());
    (requestsModel.raw as any).profiles[0].requests = ["legacy.request"];
    expect(() => validateProtocolDefinition(requestsModel)).toThrow(/forbidden legacy Protocol Definition field: requests/);

    const requiredRequestsModel = cloneModel(await loadCurrentProtocol());
    (requiredRequestsModel.raw as any).profiles[0].requiredRequests = ["legacy.request"];
    expect(() => validateProtocolDefinition(requiredRequestsModel)).toThrow(/forbidden legacy Protocol Definition field: requiredRequests/);
  });
});

describe("protocol docs consistency validator", () => {
  it("accepts the current protocol docs facts", async () => {
    const model = await loadCurrentProtocol();
    const docs = await loadProtocolDocs(repoRoot);
    expect(validateProtocolDocsConsistency(model, docs)).toContain("[OK] specs: STREAM header facts checked");
  });

  it("rejects missing stream header facts in docs", async () => {
    const model = await loadCurrentProtocol();
    const docs = await loadProtocolDocs(repoRoot);
    docs.coreSpec = docs.coreSpec.replace("cursor:uint64", "cursor:uint32");
    expect(() => validateProtocolDocsConsistency(model, docs)).toThrow(/cursor:uint64/);
  });

  it("rejects missing byte order facts in docs", async () => {
    const model = await loadCurrentProtocol();
    const docs = await loadProtocolDocs(repoRoot);
    docs.coreSpec = docs.coreSpec.replace(/Big-Endian/g, "Little-Endian");
    expect(() => validateProtocolDocsConsistency(model, docs)).toThrow(/Big-Endian/);
  });

  it("rejects yaml that disagrees with docs facts", async () => {
    const model = cloneModel(await loadCurrentProtocol());
    const docs = await loadProtocolDocs(repoRoot);
    model.stream.header.fields[1].name = "seq";
    expect(() => validateProtocolDocsConsistency(model, docs)).toThrow(/legacy field: seq|seqId:uint32/);
  });
});

describe("protocol definition emitters", () => {
  it("generates stable protocol snapshots", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "axtp-protocol-out-"));
    try {
      const model = await loadCurrentProtocol();
      await emitProtocolDocs(model, dir);
      const json = await readFile(path.join(dir, "protocol.json"), "utf8");
      const markdown = await readFile(path.join(dir, "protocol.md"), "utf8");
      expect(json).toContain("\"byteOrder\": \"big-endian\"");
      expect(json).toContain("\"byteOrderAlias\": \"network\"");
      expect(json).toContain("\"supportsStream\": false");
      expect(json).toContain("\"supportsControl\": false");
      expect(markdown).toContain("## Main Table of Contents");
      expect(markdown).toContain("## Protocol Framework");
      expect(markdown).toContain("Wire Byte Order");
      expect(markdown).toContain("big-endian / network");
      expect(markdown).toContain("## Supported Connection Profiles");
      expect(markdown).toContain("AXTP-USB-HID");
      expect(markdown).toContain("AXTP-TCP");
      expect(markdown).toContain("AXTP-WS-JSON");
      expect(markdown).toContain("AXTP-WS-CLOUD-REVERSE");
      expect(markdown).toContain("Logical Server sends Hello");
      expect(markdown).not.toContain("AXTP-HID-64");
      expect(markdown).not.toContain("Compact Header");
      expect(markdown).toContain("## audio Methods");
      expect(markdown).toContain("### audio.setAlgorithmConfig");
      expect(markdown).toContain("#### Request Fields");
      expect(markdown).toContain("#### Response Fields");
      expect(markdown).toContain("#### Payload Fields");
      expect(markdown).toContain("## Implemented Domains");
      expect(markdown).toContain("### Methods in this domain");
      expect(markdown).toContain("# Errors Reference");
      expect(markdown).toContain("# Profiles Reference");
      expect(markdown).not.toContain("## Frame Profiles");
      expect(markdown).not.toContain("## Transport Profiles");
      expect(markdown).toContain("## Payload Types");
      expect(markdown).not.toContain("## Control Rules");
      expect(markdown).not.toContain("## Stream Transfer Model");
      expect(markdown).not.toContain("## Types Reference");
      await expect(json).toMatchFileSnapshot("./__snapshots__/protocol.generated.json");
      await expect(markdown).toMatchFileSnapshot("./__snapshots__/protocol.generated.md");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("parses nullable strictly in loadProtocolDefinitionFromRaw and normalizes false to undefined", async () => {
    const model = await loadCurrentProtocol();
    const rawWithFalse = structuredClone(model.raw) as any;
    rawWithFalse.schemas.NullableNormTest = {
      kind: "object",
      fields: [
        { fieldId: 1, name: "a", type: "string", required: false, nullable: false },
        { fieldId: 2, name: "b", type: "string", required: false, nullable: true }
      ]
    };
    const loaded = loadProtocolDefinitionFromRaw(repoRoot, "contract/protocol/axtp.protocol.yaml", rawWithFalse);
    const schema = loaded.schemas.find((s) => s.name === "NullableNormTest")!;
    expect(schema.fields.find((f) => f.name === "a")?.nullable).toBeUndefined();
    expect(schema.fields.find((f) => f.name === "b")?.nullable).toBe(true);

    for (const invalid of [null, "false", 1]) {
      const badRaw = structuredClone(model.raw) as any;
      badRaw.schemas.NullableBadTest = {
        kind: "object",
        fields: [{ fieldId: 1, name: "a", type: "string", required: false, nullable: invalid }]
      };
      expect(() => loadProtocolDefinitionFromRaw(repoRoot, "contract/protocol/axtp.protocol.yaml", badRaw)).toThrow(
        expect.objectContaining({ code: "AXTP-GEN-1001", message: "field nullable must be a boolean" })
      );
    }
  });

  it("validates nullable rules and emits TLV reachability warnings in validateProtocolDefinition", async () => {
    const base = await loadCurrentProtocol();

    const badDefault = cloneModel(base);
    badDefault.schemas.push({
      name: "BadNullDefault",
      kind: "object",
      fields: [{ fieldId: 1, name: "a", type: "string", required: false, default: null }]
    });
    expect(() => validateProtocolDefinition(badDefault)).toThrow(
      expect.objectContaining({ code: "AXTP-GEN-1004", message: expect.stringMatching(/with default: null must declare nullable: true/) })
    );

    const falseNullDefault = cloneModel(base);
    falseNullDefault.schemas.push({
      name: "FalseNullDefault",
      kind: "object",
      fields: [{ fieldId: 1, name: "a", type: "string", required: false, nullable: false, default: null }]
    });
    expect(() => validateProtocolDefinition(falseNullDefault)).toThrow(
      expect.objectContaining({ code: "AXTP-GEN-1004", message: expect.stringMatching(/with default: null must declare nullable: true/) })
    );

    const validNullDefault = cloneModel(base);
    validNullDefault.schemas.push({
      name: "ValidNullDefault",
      kind: "object",
      fields: [{ fieldId: 1, name: "a", type: "string", required: false, nullable: true, default: null }]
    });
    expect(() => validateProtocolDefinition(validNullDefault)).not.toThrow();

    const badType = cloneModel(base);
    badType.schemas.push({
      name: "BadNullableType",
      kind: "object",
      fields: [{ fieldId: 1, name: "a", type: "string", required: false, nullable: "true" as unknown as boolean }]
    });
    expect(() => validateProtocolDefinition(badType)).toThrow(
      expect.objectContaining({ code: "AXTP-GEN-1004" })
    );

    const withWarn = cloneModel(base);
    withWarn.schemas.push(
      {
        name: "TlvTypeNullable",
        kind: "object",
        fields: [{ fieldId: 1, name: "note", type: "string", required: false, nullable: true }]
      },
      {
        name: "TlvArrayItemNullable",
        kind: "object",
        fields: [{ fieldId: 1, name: "tag", type: "string", required: false, nullable: true }]
      },
      {
        name: "TlvVariantNullable",
        kind: "object",
        fields: [{ fieldId: 1, name: "schedule", type: "string", required: false, nullable: true }]
      },
      {
        name: "TlvResponseNullable",
        kind: "object",
        fields: [{ fieldId: 1, name: "reason", type: "string", required: false, nullable: true }]
      }
    );
    const req = withWarn.schemas.find((s) => s.name === "AudioSetAlgorithmConfigRequest")!;
    req.fields.push(
      { fieldId: 96, name: "byType", type: "TlvTypeNullable", required: false },
      { fieldId: 97, name: "items", type: "array", array: { itemSchema: "TlvArrayItemNullable" }, required: false },
      { fieldId: 98, name: "kind", type: "enum", enumValues: ["a"], required: true },
      {
        fieldId: 99,
        name: "payload",
        type: "object",
        variants: { discriminator: "kind", mapping: { a: "TlvVariantNullable" } },
        required: false
      }
    );
    const maxAudioBitOffset = Math.max(
      ...withWarn.methods.filter((method) => method.domain === "audio").map((method) => method.bitOffset)
    );
    withWarn.methods.push(
      {
        name: "audio.tlvResponseNullable",
        description: "Test TLV method reaching nullable field on response side.",
        methodId: 0x09fe,
        bitOffset: maxAudioBitOffset + 1,
        domain: "audio",
        since: "1.0.0",
        status: "stable",
        request: { type: "Empty" },
        response: { type: "TlvResponseNullable" },
        encodings: ["tlv"],
        capabilities: [],
        events: [],
        errors: ["SUCCESS"]
      },
      {
        name: "audio.jsonOnlyNullable",
        description: "Test JSON-only method referencing nullable fields.",
        methodId: 0x09ff,
        bitOffset: maxAudioBitOffset + 2,
        domain: "audio",
        since: "1.0.0",
        status: "stable",
        request: { type: "AudioSetAlgorithmConfigRequest" },
        response: { type: "TlvResponseNullable" },
        encodings: ["json"],
        capabilities: [],
        events: [],
        errors: ["SUCCESS"]
      }
    );

    const messages = validateProtocolDefinition(withWarn);
    expect(messages).toContain(
      "[WARN] audio.setAlgorithmConfig: declares TLV encoding while referencing nullable field(s) (TlvArrayItemNullable.tag, TlvTypeNullable.note, TlvVariantNullable.schedule); AXTP v1 TLV has no null sentinel and omits null fields"
    );
    expect(messages).toContain(
      "[WARN] audio.tlvResponseNullable: declares TLV encoding while referencing nullable field(s) (TlvResponseNullable.reason); AXTP v1 TLV has no null sentinel and omits null fields"
    );
    expect(messages.some((msg) => msg.includes("audio.jsonOnlyNullable"))).toBe(false);
  });

  it("terminates on cyclic schema references and warns once per reachable nullable field in validateProtocolDefinition", async () => {
    const withCycle = cloneModel(await loadCurrentProtocol());
    withCycle.schemas.push(
      {
        name: "CycleA",
        kind: "object",
        fields: [
          { fieldId: 1, name: "note", type: "string", required: false, nullable: true },
          { fieldId: 2, name: "b", type: "CycleB", required: false }
        ]
      },
      {
        name: "CycleB",
        kind: "object",
        fields: [{ fieldId: 1, name: "a", type: "CycleA", required: false }]
      }
    );
    const method = withCycle.methods.find((item) => item.name === "audio.setAlgorithmConfig")!;
    method.request.type = "CycleA";
    method.response.type = "Empty";

    const messages = validateProtocolDefinition(withCycle);
    const methodWarnings = messages.filter((msg) => msg.startsWith("[WARN] audio.setAlgorithmConfig:"));
    expect(methodWarnings).toEqual([
      "[WARN] audio.setAlgorithmConfig: declares TLV encoding while referencing nullable field(s) (CycleA.note); AXTP v1 TLV has no null sentinel and omits null fields"
    ]);
  });

  it("round-trips nullable through YAML IR and renders nullable in protocol.json and protocol.md", async () => {
    const sources = structuredClone(await loadProtocolSources(repoRoot));
    sources.schemas.push(
      {
        name: "NullableRoundTripSub",
        type: "object",
        fields: [{ id: 1, name: "id", type: "string", required: true, deprecated: false }]
      },
      {
        name: "NullableRoundTripSchema",
        type: "object",
        fields: [
          { id: 1, name: "label", type: "string", required: false, nullable: true, default: null, deprecated: false },
          { id: 2, name: "sub", type: "NullableRoundTripSub", required: false, nullable: true, deprecated: false },
          { id: 3, name: "tags", type: "array", array: { itemType: "string" }, required: false, nullable: true, deprecated: false },
          { id: 4, name: "off", type: "string", required: false, nullable: false, deprecated: false },
          { id: 5, name: "plain", type: "uint32", required: true, deprecated: false }
        ]
      }
    );
    const firstMethod = sources.methods[0];
    firstMethod.responseSchema = "NullableRoundTripSchema";

    const requireField = <T extends { name: string }>(fields: T[], name: string, source: string): T => {
      const found = fields.find((item) => item.name === name);
      if (!found) throw new Error(`Missing field ${name} in ${source}`);
      return found;
    };

    const dir = await mkdtemp(path.join(os.tmpdir(), "axtp-nullable-roundtrip-"));
    try {
      const raw = buildProtocolDefinitionRaw(sources);
      const yamlPath = path.join(dir, "contract", "protocol", "axtp.protocol.yaml");
      await writeProtocolDefinition(raw, yamlPath);
      const yamlText = await readFile(yamlPath, "utf8");

      const yamlDoc = YAML.parse(yamlText) as {
        schemas: Record<string, { fields: Array<Record<string, unknown>> }>;
      };
      const yamlSchema = yamlDoc.schemas.NullableRoundTripSchema;
      const yamlSub = yamlDoc.schemas.NullableRoundTripSub;
      if (!yamlSchema || !yamlSub) {
        throw new Error("Missing NullableRoundTrip schemas in parsed YAML");
      }
      const yamlLabel = requireField(yamlSchema.fields as Array<{ name: string } & Record<string, unknown>>, "label", "YAML NullableRoundTripSchema");
      const yamlSubField = requireField(yamlSchema.fields as Array<{ name: string } & Record<string, unknown>>, "sub", "YAML NullableRoundTripSchema");
      const yamlTags = requireField(yamlSchema.fields as Array<{ name: string } & Record<string, unknown>>, "tags", "YAML NullableRoundTripSchema");
      const yamlOff = requireField(yamlSchema.fields as Array<{ name: string } & Record<string, unknown>>, "off", "YAML NullableRoundTripSchema");
      const yamlPlain = requireField(yamlSchema.fields as Array<{ name: string } & Record<string, unknown>>, "plain", "YAML NullableRoundTripSchema");
      const yamlSubId = requireField(yamlSub.fields as Array<{ name: string } & Record<string, unknown>>, "id", "YAML NullableRoundTripSub");

      expect(yamlLabel.nullable).toBe(true);
      expect(yamlLabel.default).toBeNull();
      expect(yamlSubField.nullable).toBe(true);
      expect(yamlTags.nullable).toBe(true);
      expect(Object.hasOwn(yamlOff, "nullable")).toBe(false);
      expect(Object.hasOwn(yamlPlain, "nullable")).toBe(false);
      expect(Object.hasOwn(yamlSubId, "nullable")).toBe(false);

      const reloaded = await loadProtocolDefinition(dir);
      const reloadedSchema = reloaded.schemas.find((s) => s.name === "NullableRoundTripSchema");
      const reloadedSub = reloaded.schemas.find((s) => s.name === "NullableRoundTripSub");
      if (!reloadedSchema || !reloadedSub) {
        throw new Error("Missing NullableRoundTrip schemas in loadProtocolDefinition result");
      }
      const reloadedLabel = requireField(reloadedSchema.fields, "label", "reloaded NullableRoundTripSchema");
      const reloadedSubField = requireField(reloadedSchema.fields, "sub", "reloaded NullableRoundTripSchema");
      const reloadedTags = requireField(reloadedSchema.fields, "tags", "reloaded NullableRoundTripSchema");
      const reloadedOff = requireField(reloadedSchema.fields, "off", "reloaded NullableRoundTripSchema");
      const reloadedPlain = requireField(reloadedSchema.fields, "plain", "reloaded NullableRoundTripSchema");
      const reloadedSubId = requireField(reloadedSub.fields, "id", "reloaded NullableRoundTripSub");

      expect(reloadedLabel.nullable).toBe(true);
      expect(reloadedLabel.default).toBeNull();
      expect(reloadedSubField.nullable).toBe(true);
      expect(reloadedTags.nullable).toBe(true);
      expect(reloadedOff.nullable).toBeUndefined();
      expect(reloadedPlain.nullable).toBeUndefined();
      expect(reloadedSubId.nullable).toBeUndefined();

      await emitProtocolDocs(reloaded, path.join(dir, "docs"));
      const json = await readFile(path.join(dir, "docs", "protocol.json"), "utf8");
      const markdown = await readFile(path.join(dir, "docs", "protocol.md"), "utf8");

      const jsonDoc = JSON.parse(json) as {
        schemas: Array<{ name: string; fields: Array<{ name: string } & Record<string, unknown>> }>;
      };
      const jsonSchema = jsonDoc.schemas.find((s) => s.name === "NullableRoundTripSchema");
      const jsonSub = jsonDoc.schemas.find((s) => s.name === "NullableRoundTripSub");
      if (!jsonSchema || !jsonSub) {
        throw new Error("Missing NullableRoundTrip schemas in parsed protocol.json");
      }
      const jsonLabel = requireField(jsonSchema.fields, "label", "JSON NullableRoundTripSchema");
      const jsonSubField = requireField(jsonSchema.fields, "sub", "JSON NullableRoundTripSchema");
      const jsonTags = requireField(jsonSchema.fields, "tags", "JSON NullableRoundTripSchema");
      const jsonOff = requireField(jsonSchema.fields, "off", "JSON NullableRoundTripSchema");
      const jsonPlain = requireField(jsonSchema.fields, "plain", "JSON NullableRoundTripSchema");
      const jsonSubId = requireField(jsonSub.fields, "id", "JSON NullableRoundTripSub");

      expect(jsonLabel.nullable).toBe(true);
      expect(jsonLabel.default).toBeNull();
      expect(jsonSubField.nullable).toBe(true);
      expect(jsonTags.nullable).toBe(true);
      expect(Object.hasOwn(jsonOff, "nullable")).toBe(false);
      expect(Object.hasOwn(jsonPlain, "nullable")).toBe(false);
      expect(Object.hasOwn(jsonSubId, "nullable")).toBe(false);

      const mdLines = markdown.split(/\r?\n/);
      const typeMarker = "Type: `NullableRoundTripSchema`";
      const markerIndices: number[] = [];
      for (let i = 0; i < mdLines.length; i += 1) {
        if (mdLines[i] === typeMarker) markerIndices.push(i);
      }
      if (markerIndices.length !== 1) {
        throw new Error(`Expected exactly 1 occurrence of ${typeMarker} in protocol.md, found ${markerIndices.length}`);
      }
      const markerIndex = markerIndices[0];
      if (markerIndex < 2 || mdLines[markerIndex - 2] !== "#### Response Fields" || mdLines[markerIndex - 1] !== "") {
        throw new Error(`Unexpected heading preceding ${typeMarker} in protocol.md`);
      }
      const headerLine = mdLines[markerIndex + 2];
      const separatorLine = mdLines[markerIndex + 3];
      if (
        mdLines[markerIndex + 1] !== "" ||
        headerLine !== "| Name | Type | Field ID | Description | Value Restrictions | ?Default Behavior |" ||
        separatorLine !== "| ---- | :---: | :---: | ---- | :---: | ---- |"
      ) {
        throw new Error(`Unexpected field table header for ${typeMarker} in protocol.md`);
      }
      const dataLines: string[] = [];
      for (let i = markerIndex + 4; i < mdLines.length && mdLines[i].startsWith("|"); i += 1) {
        dataLines.push(mdLines[i]);
      }
      if (dataLines.length !== 5) {
        throw new Error(`Expected 5 data rows in NullableRoundTripSchema table, found ${dataLines.length}`);
      }

      const escapedPipePlaceholder = "\u0000ESCAPED_PIPE\u0000";
      const parsedRows = dataLines.map((line) => {
        if (!line.startsWith("| ") || !line.endsWith(" |")) {
          throw new Error(`Unexpected markdown table row: ${line}`);
        }
        const cells = line
          .slice(2, -2)
          .replaceAll("\\|", escapedPipePlaceholder)
          .split(" | ")
          .map((cell) => cell.replaceAll(escapedPipePlaceholder, "\\|"));
        if (cells.length !== 6) {
          throw new Error(`Expected 6 columns in markdown table row, got ${cells.length}: ${line}`);
        }
        return [cells[0], cells[1], cells[3], cells[4], cells[5]];
      });

      expect(parsedRows).toEqual([
        ["?label", "String \\| null", "-", "nullable", "Default: null"],
        ["?sub", "NullableRoundTripSub \\| null", "-", "nullable", "Omit if not used."],
        ["?tags", "Array<String> \\| null", "-", "array.itemType=string, nullable", "Omit if not used."],
        ["?off", "String", "-", "None", "Omit if not used."],
        ["plain", "UInt32", "-", "None", "N/A"]
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
