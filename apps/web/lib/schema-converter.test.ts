import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validationIssues } from "./form-eval";
import { formToJsonSchema, SchemaConversionError, schemaToFormDefinition } from "./schema-converter";

describe("JSON Schema converter", () => {
  it("flattens nested objects and keeps required, enum, email, and numeric constraints", () => {
    const definition = schemaToFormDefinition(JSON.stringify({
      title: "Contact request",
      type: "object",
      properties: {
        profile: {
          type: "object",
          required: ["email"],
          properties: {
            email: { type: "string", format: "email" },
            department: { type: "string", enum: ["Sales", "Support"] },
          },
        },
        age: { type: "integer", minimum: 18, maximum: 120 },
      },
      required: ["profile", "age"],
    }));

    assert.equal(definition.title, "Contact request");
    assert.equal(definition.fields[0]?.label, "profile — email");
    assert.equal(definition.fields[0]?.type, "email");
    assert.equal(definition.fields[0]?.required, true);
    assert.equal(definition.fields[1]?.type, "single_choice");
    assert.equal(definition.fields[1]?.options?.map((option) => option.label).join(","), "Sales,Support");
    assert.deepEqual(definition.fields[2]?.constraints, { integer: true, minimum: 18, maximum: 120 });
  });

  it("round-trips required, enum, bounds, and string constraints", () => {
    const definition = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: {
        age: { type: "integer", minimum: 18, maximum: 120 },
        role: { type: "string", enum: ["admin", "member"] },
        code: { type: "string", minLength: 3, maxLength: 8, pattern: "^[A-Z]+$" },
      },
      required: ["age", "role"],
    }));
    const result = formToJsonSchema(definition) as {
      properties: Record<string, Record<string, unknown>>;
      required: string[];
    };

    assert.deepEqual(result.required, ["age", "role"]);
    assert.equal(result.properties.age?.type, "integer");
    assert.equal(result.properties.age?.minimum, 18);
    assert.equal(result.properties.age?.maximum, 120);
    assert.deepEqual(result.properties.role?.enum, ["admin", "member"]);
    assert.equal(result.properties.code?.minLength, 3);
    assert.equal(result.properties.code?.maxLength, 8);
    assert.equal(result.properties.code?.pattern, "^[A-Z]+$");
  });
  it("enforces imported validation bounds in the shared answer contract", () => {
    const definition = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: {
        age: { type: "integer", minimum: 18, maximum: 120 },
        code: { type: "string", minLength: 3, maxLength: 8, pattern: "^[A-Z]+$" },
      },
    }));
    const [age, code] = definition.fields;
    assert.ok(age && code);
    assert.equal(validationIssues(definition, { [age.fieldId]: "17", [code.fieldId]: "ab" }).length, 2);
    assert.deepEqual(validationIssues(definition, { [age.fieldId]: "18", [code.fieldId]: "ABC" }), []);
  });

  it("rejects whitespace-only pattern values and matches adversarial patterns safely", () => {
    const definition = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: { code: { type: "string", minLength: 1, pattern: "^\\S+$" } },
    }));
    const field = definition.fields[0];
    assert.ok(field);
    assert.equal(validationIssues(definition, { [field.fieldId]: " " }).length, 1);
    assert.equal(validationIssues(definition, { [field.fieldId]: "" }).length, 1);

    const patternOnly = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: { code: { type: "string", pattern: "^\\S+$" } },
    }));
    const patternOnlyField = patternOnly.fields[0];
    assert.ok(patternOnlyField);
    assert.equal(validationIssues(patternOnly, { [patternOnlyField.fieldId]: "" }).length, 1);

    const adversarial = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: { code: { type: "string", pattern: "(a+)+$" } },
    }));
    const adversarialField = adversarial.fields[0];
    assert.ok(adversarialField);
    assert.equal(validationIssues(adversarial, { [adversarialField.fieldId]: `${"a".repeat(10_000)}!` }).length, 1);
  });

  it("intersects const with enum and rejects an empty intersection", () => {
    const definition = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: { status: { type: "string", enum: ["pending", "ready"], const: "ready" } },
    }));
    assert.deepEqual(definition.fields[0]?.options?.map((option) => option.label), ["ready"]);
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"status":{"type":"string","enum":["pending"],"const":"ready"}}}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.status"),
    );
  });

  it("rejects enum metadata that would be lost during conversion", () => {
    const declarations = [
      { schema: { type: "string", format: "email", enum: ["not-an-email"] }, message: ".format" },
      { schema: { type: "number", enum: ["1"] }, message: "string enum/const" },
      { schema: { type: "number", format: "email" }, message: ".format" },
    ];
    for (const declaration of declarations) {
      const source = JSON.stringify({ type: "object", properties: { value: declaration.schema } });
      assert.throws(
        () => schemaToFormDefinition(source),
        (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.value") && error.message.includes(declaration.message),
      );
    }
  });


  it("rejects unsupported array item constraints and regex syntax with paths", () => {
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"tags":{"type":"array","items":{"type":"string","enum":["a"],"minLength":2}}}}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.tags.items") && error.message.includes("minLength"),
    );
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"tags":{"type":"array","items":{"type":"number","enum":["1"]}}}}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.tags.items.type"),
    );
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"code":{"type":"string","pattern":"(?=x)x"}}}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.code.pattern"),
    );
  });

  it("rejects array-level enum and const constraints", () => {
    for (const restriction of ['"enum":["a"]', '"const":"a"']) {
      const source = `{"type":"object","properties":{"tags":{"type":"array",${restriction},"items":{"type":"string","enum":["a","b"]}}}}`;
      assert.throws(
        () => schemaToFormDefinition(source),
        (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.tags") && error.message.includes("array-level enum and const"),
      );
    }
  });

  it("rejects nested object constraints that flattening cannot preserve", () => {
    const restrictions = [
      { enum: [{ city: "Paris" }] },
      { const: { city: "Paris" } },
      { pattern: "^object$" },
    ];
    for (const restriction of restrictions) {
      const keyword = Object.keys(restriction)[0] ?? "";
      const address = Object.assign(
        { type: "object", properties: { city: { type: "string" } } },
        restriction,
      );
      const source = JSON.stringify({ type: "object", properties: { address } });
      assert.throws(
        () => schemaToFormDefinition(source),
        (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.address") && error.message.includes(keyword),
      );
    }
  });

  it("rejects optional nested objects with conditional required fields", () => {
    const source = '{"type":"object","properties":{"address":{"type":"object","properties":{"city":{"type":"string"},"line2":{"type":"string"}},"required":["city"]}}}';
    assert.throws(
      () => schemaToFormDefinition(source),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.address") && error.message.includes("cannot be flattened safely"),
    );
  });


  it("rejects required names without matching properties", () => {
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"name":{"type":"string"}},"required":["missing"]}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$root.required") && error.message.includes("missing"),
    );
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"address":{"type":"object","properties":{"city":{"type":"string"}},"required":["missing"]}}}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.address.required") && error.message.includes("missing"),
    );
  });




  it("preserves array enum bounds and enforces empty and oversized selections", () => {
    const definition = schemaToFormDefinition(JSON.stringify({
      type: "object",
      properties: {
        topics: { type: "array", items: { type: "string", enum: ["a", "b", "c"] }, minItems: 1, maxItems: 2 },
      },
    }));
    const field = definition.fields[0];
    assert.ok(field);
    assert.equal(validationIssues(definition, {}).length, 1);
    const options = field.options ?? [];
    assert.deepEqual(validationIssues(definition, { [field.fieldId]: [options[0]!.optionId, options[1]!.optionId] }), []);
    assert.equal(validationIssues(definition, { [field.fieldId]: options.map((option) => option.optionId) }).length, 1);
  });



  it("rejects keywords outside the documented subset with a path", () => {
    assert.throws(
      () => schemaToFormDefinition('{"type":"object","properties":{"name":{"$ref":"#/definitions/name"}}}'),
      (error: unknown) => error instanceof SchemaConversionError && error.message.includes("$.properties.name") && error.message.includes("$ref"),
    );
  });
});
