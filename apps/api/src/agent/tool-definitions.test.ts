import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { AGENT_TOOL_NAMES } from "@furnigrid/contracts";

import {
  AGENT_TOOL_DEFINITIONS,
  AGENT_TOOL_DESCRIPTIONS,
  TOOL_INPUT_SCHEMAS,
  hashToolInput,
  isAgentToolName,
  safeToolLabel,
  sanitizeUntrustedText,
} from "./tool-definitions.js";

const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";
const CONFIGURATION = {
  selections: { finish: "walnut", hardware: "brass", storage: "seven_drawers" },
};

describe("agent tool definitions", () => {
  it("exposes exactly the six read-only tools in contract order", () => {
    assert.deepEqual(
      AGENT_TOOL_DEFINITIONS.map((tool) => tool.name),
      [...AGENT_TOOL_NAMES],
    );
    assert.equal(AGENT_TOOL_DEFINITIONS.length, 6);
    for (const writeTool of [
      "save_design",
      "create_quote_request",
      "compare_configurations",
      "get_my_saved_designs",
      "get_saved_design",
      "update_product",
      "publish_product",
      "set_price",
    ]) {
      assert.equal(isAgentToolName(writeTool), false, `${writeTool} must not be exposed`);
      assert.equal(
        AGENT_TOOL_DEFINITIONS.some((tool) => tool.name === writeTool),
        false,
      );
    }
  });

  it("generates strict JSON schemas with the expected required fields", () => {
    const byName = new Map(AGENT_TOOL_DEFINITIONS.map((tool) => [tool.name, tool]));

    for (const tool of AGENT_TOOL_DEFINITIONS) {
      assert.equal(tool.parameters.type, "object");
      assert.equal(tool.parameters.additionalProperties, false, `${tool.name} must reject extras`);
      assert.equal(typeof tool.description, "string");
      assert.ok(tool.description.length > 20);
    }

    const search = byName.get("search_products")!.parameters as {
      properties: Record<string, { description?: string }>;
      required?: string[];
    };
    assert.ok(search.properties.query);
    assert.ok(search.properties.category);
    assert.ok(search.properties.maxPriceMinor);
    assert.equal(search.required, undefined);
    assert.match(AGENT_TOOL_DESCRIPTIONS.search_products, /paisa/i);
    assert.match(AGENT_TOOL_DESCRIPTIONS.search_products, /17000000/);
    assert.match(search.properties.maxPriceMinor.description ?? "", /paisa/i);
    assert.match(search.properties.maxPriceMinor.description ?? "", /17000000/);

    for (const name of ["validate_configuration", "calculate_estimate"] as const) {
      const parameters = byName.get(name)!.parameters as {
        required: string[];
        properties: Record<string, unknown>;
      };
      assert.deepEqual(parameters.required, ["productId", "schemaVersion", "configuration"]);
      assert.deepEqual(Object.keys(parameters.properties).sort(), [
        "configuration",
        "productId",
        "schemaVersion",
      ]);
    }

    const schema = byName.get("get_product_configuration_schema")!.parameters as {
      required: string[];
    };
    assert.deepEqual(schema.required, ["productId"]);

    const options = byName.get("get_option_details")!.parameters as { required: string[] };
    assert.deepEqual(options.required, ["productId", "optionKeys"]);

    const preview = byName.get("prepare_configuration_preview")!.parameters as {
      required: string[];
    };
    assert.deepEqual(preview.required, ["productId", "configuration"]);
  });

  it("rejects unknown fields and malformed money in every tool input schema", () => {
    const validInputs: Record<string, Record<string, unknown>> = {
      search_products: { query: "desk", maxPriceMinor: 17_000_000 },
      get_product_configuration_schema: { productId: PRODUCT_ID },
      get_option_details: { productId: PRODUCT_ID, optionKeys: ["walnut"] },
      validate_configuration: {
        productId: PRODUCT_ID,
        schemaVersion: 1,
        configuration: CONFIGURATION,
      },
      calculate_estimate: { productId: PRODUCT_ID, schemaVersion: 1, configuration: CONFIGURATION },
      prepare_configuration_preview: { productId: PRODUCT_ID, configuration: CONFIGURATION },
    };

    for (const name of AGENT_TOOL_NAMES) {
      const schema = TOOL_INPUT_SCHEMAS[name];
      assert.equal(
        schema.safeParse(validInputs[name]).success,
        true,
        `${name} accepts valid input`,
      );
      assert.equal(
        schema.safeParse({ ...validInputs[name], extra: true }).success,
        false,
        `${name} rejects unknown fields`,
      );
    }

    assert.equal(
      TOOL_INPUT_SCHEMAS.search_products.safeParse({ maxPriceMinor: 170000.5 }).success,
      false,
    );
    assert.equal(
      TOOL_INPUT_SCHEMAS.search_products.safeParse({ maxPriceMinor: "170000" }).success,
      false,
    );
    assert.equal(
      TOOL_INPUT_SCHEMAS.search_products.safeParse({ maxPriceMinor: -1 }).success,
      false,
    );
    assert.equal(
      TOOL_INPUT_SCHEMAS.get_product_configuration_schema.safeParse({ productId: "not-a-uuid" })
        .success,
      false,
    );
    assert.equal(
      TOOL_INPUT_SCHEMAS.validate_configuration.safeParse({
        ...validInputs.validate_configuration,
        configuration: {
          ...CONFIGURATION,
          dimensions: { widthMm: 1200, colour: "walnut" },
        },
      }).success,
      false,
    );
    assert.equal(
      TOOL_INPUT_SCHEMAS.prepare_configuration_preview.safeParse({
        ...validInputs.prepare_configuration_preview,
        schemaVersion: 1,
      }).success,
      false,
    );
  });

  it("hashes tool inputs deterministically without storing the payload", () => {
    const first = hashToolInput({ b: [2, 3], a: 1 });
    const second = hashToolInput({ a: 1, b: [2, 3] });
    assert.equal(first, second);
    assert.match(first, /^[0-9a-f]{64}$/);
    assert.notEqual(first, hashToolInput({ a: 1, b: [2, 4] }));
    assert.match(hashToolInput(undefined), /^[0-9a-f]{64}$/);
    assert.notEqual(first, "a:1");
  });

  it("sanitizes and bounds untrusted text and tool labels", () => {
    assert.equal(sanitizeUntrustedText("  hello\u0000\n\tworld  ", 100), "hello world");
    assert.equal(sanitizeUntrustedText("abcdefghij", 7), "abcd...");
    assert.equal(sanitizeUntrustedText("abcdef", 6), "abcdef");
    assert.equal(safeToolLabel("save_design"), "save_design");
    assert.equal(safeToolLabel("bad name<script>"), "bad_name_script_");
    assert.equal(safeToolLabel(""), "unknown");
    assert.equal(safeToolLabel("x".repeat(100)).length, 64);
  });
});
