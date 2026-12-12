import { compileSafePattern, formDefinitionSchema, MAX_FIELDS_PER_FORM, MAX_OPTIONS_PER_FIELD, type FormDefinition, type FormField } from "./form-schema";
import { newIdClient } from "./client-ids";

type JsonObject = Record<string, unknown>;

const ROOT_KEYWORDS = new Set(["$schema", "$id", "title", "description", "type", "properties", "required", "additionalProperties"]);
const FIELD_KEYWORDS = new Set([
  "$schema", "$id", "title", "description", "type", "format", "enum", "const", "properties", "required",
  "additionalProperties", "items", "minLength", "maxLength", "pattern", "minimum", "maximum", "minItems", "maxItems",
]);
const ARRAY_ITEM_KEYWORDS = new Set(["$schema", "$id", "title", "description", "type", "enum", "const"]);

export class SchemaConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchemaConversionError";
  }
}

function record(value: unknown): JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : null;
}

function unsupportedKeys(value: JsonObject, allowed: Set<string>, path: string): void {
  const unknown = Object.keys(value).find((key) => !allowed.has(key));
  if (unknown) throw new SchemaConversionError(`${path}: unsupported JSON Schema keyword "${unknown}".`);
}

function stringList(value: unknown, path: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    throw new SchemaConversionError(`${path}: expected an array of property names.`);
  }
  return value as string[];
}

function assertRequiredProperties(required: string[], properties: JsonObject, path: string): void {
  const missing = required.find((name) => !Object.prototype.hasOwnProperty.call(properties, name));
  if (missing !== undefined) {
    throw new SchemaConversionError(`${path}: required property "${missing}" has no schema.`);
  }
}


function finiteNumber(value: unknown, path: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new SchemaConversionError(`${path}: expected a finite number.`);
  }
  return value;
}

function integer(value: unknown, path: string): number | undefined {
  const result = finiteNumber(value, path);
  if (result !== undefined && (!Number.isInteger(result) || result < 0)) {
    throw new SchemaConversionError(`${path}: expected a non-negative integer.`);
  }
  return result;
}

function assertNoAdditionalProperties(schema: JsonObject, path: string): void {
  if (schema.additionalProperties !== undefined && schema.additionalProperties !== false) {
    throw new SchemaConversionError(`${path}: additionalProperties must be false or omitted.`);
  }
}

function jsonSchemaConstraints(schema: JsonObject, path: string): NonNullable<FormField["constraints"]> | null {
  const constraints: NonNullable<FormField["constraints"]> = {};
  const minLength = integer(schema.minLength, `${path}.minLength`);
  const maxLength = integer(schema.maxLength, `${path}.maxLength`);
  const minimum = finiteNumber(schema.minimum, `${path}.minimum`);
  const maximum = finiteNumber(schema.maximum, `${path}.maximum`);
  const minItems = integer(schema.minItems, `${path}.minItems`);
  const maxItems = integer(schema.maxItems, `${path}.maxItems`);
  if (minLength !== undefined) constraints.minLength = minLength;
  if (maxLength !== undefined) constraints.maxLength = maxLength;
  if (minimum !== undefined) constraints.minimum = minimum;
  if (maximum !== undefined) constraints.maximum = maximum;
  if (minItems !== undefined) constraints.minItems = minItems;
  if (maxItems !== undefined) constraints.maxItems = maxItems;
  if (schema.type === "integer") constraints.integer = true;
  if (schema.pattern !== undefined) {
    if (typeof schema.pattern !== "string" || schema.pattern.length > 500) {
      throw new SchemaConversionError(`${path}.pattern: expected a string of at most 500 characters.`);
    }
    try {
      compileSafePattern(schema.pattern);
    } catch {
      throw new SchemaConversionError(`${path}.pattern: expected supported RE2-compatible regular expression syntax.`);
    }
    constraints.pattern = schema.pattern;
  }
  if (minLength !== undefined && maxLength !== undefined && minLength > maxLength) {
    throw new SchemaConversionError(`${path}: minLength exceeds maxLength.`);
  }
  if (minimum !== undefined && maximum !== undefined && minimum > maximum) {
    throw new SchemaConversionError(`${path}: minimum exceeds maximum.`);
  }
  if (minItems !== undefined && maxItems !== undefined && minItems > maxItems) {
    throw new SchemaConversionError(`${path}: minItems exceeds maxItems.`);
  }
  return Object.keys(constraints).length ? constraints : null;
}

function schemaEnum(schema: JsonObject, path: string): string[] | null {
  const enumValues = schema.enum;
  const constant = schema.const;
  if (enumValues === undefined && constant === undefined) return null;
  const values = enumValues === undefined ? [constant] : enumValues;
  if (!Array.isArray(values) || values.length === 0 || values.length > MAX_OPTIONS_PER_FIELD || values.some((value) => typeof value !== "string")) {
    throw new SchemaConversionError(`${path}: enum must contain 1–${MAX_OPTIONS_PER_FIELD} strings.`);
  }
  const uniqueValues = [...new Set(values as string[])];
  if (constant !== undefined) {
    if (typeof constant !== "string") {
      throw new SchemaConversionError(`${path}.const: only string constants are supported.`);
    }
    if (!uniqueValues.includes(constant)) {
      throw new SchemaConversionError(`${path}: enum and const have no common value.`);
    }
    return [constant];
  }
  return uniqueValues;
}

function fieldFor(
  raw: JsonObject,
  fieldName: string,
  path: string,
  required: boolean,
  fields: FormField[],
): void {
  unsupportedKeys(raw, FIELD_KEYWORDS, path);
  assertNoAdditionalProperties(raw, path);

  const properties = record(raw.properties);
  if (properties) {
    unsupportedKeys(raw, ROOT_KEYWORDS, path);
    if (raw.type !== undefined && raw.type !== "object") throw new SchemaConversionError(`${path}: properties require type "object".`);
    const requiredNames = stringList(raw.required, `${path}.required`);
    assertRequiredProperties(requiredNames, properties, `${path}.required`);
    const nestedRequired = new Set(requiredNames);
    if (!required && nestedRequired.size > 0 && Object.keys(properties).length > 1) {
      throw new SchemaConversionError(`${path}: optional objects with required properties cannot be flattened safely.`);
    }
    for (const [name, value] of Object.entries(properties)) {
      const child = record(value);
      if (!child) throw new SchemaConversionError(`${path}.properties.${name}: expected an object.`);
      fieldFor(child, `${fieldName} — ${String(child.title ?? name)}`, `${path}.properties.${name}`, required && nestedRequired.has(name), fields);
    }
    return;
  }

  const type = raw.type;
  if (raw.format !== undefined && type !== undefined && type !== "string") {
    throw new SchemaConversionError(`${path}.format: formats are supported only for string fields.`);
  }
  if (type === "array" && (raw.enum !== undefined || raw.const !== undefined)) {
    throw new SchemaConversionError(`${path}: array-level enum and const are unsupported; use items.enum for allowed values.`);
  }
  const values = schemaEnum(raw, path);
  let fieldType: FormField["type"];
  let options: FormField["options"] = null;
  let constraints = jsonSchemaConstraints(raw, path);

  if (type === "array") {
    const items = record(raw.items);
    if (!items) throw new SchemaConversionError(`${path}: arrays need string items with enum values.`);
    unsupportedKeys(items, ARRAY_ITEM_KEYWORDS, `${path}.items`);
    if (items.type !== undefined && items.type !== "string") {
      throw new SchemaConversionError(`${path}.items.type: only string items are supported.`);
    }
    const itemValues = schemaEnum(items, `${path}.items`);
    if (!itemValues) throw new SchemaConversionError(`${path}: arrays need string items with enum values.`);
    fieldType = "multiple_choice";
    options = itemValues.map((label) => ({ optionId: newIdClient("opt_"), label }));
  } else if (values) {
    if (type !== undefined && type !== "string") {
      throw new SchemaConversionError(`${path}: string enum/const requires type "string".`);
    }
    if (raw.format !== undefined) {
      throw new SchemaConversionError(`${path}.format: format cannot be combined with string enum/const.`);
    }
    fieldType = "single_choice";
    options = values.map((label) => ({ optionId: newIdClient("opt_"), label }));
  } else if (type === "string" || type === undefined) {
    const format = raw.format;
    if (format !== undefined && format !== "email" && format !== "date") {
      throw new SchemaConversionError(`${path}.format: only email and date are supported.`);
    }
    fieldType = format === "email" ? "email" : format === "date" ? "date" : "short_text";
  } else if (type === "number" || type === "integer") {
    fieldType = "number";
  } else {
    throw new SchemaConversionError(`${path}.type: unsupported type "${String(type)}".`);
  }

  if (fieldType !== "number" && constraints && (constraints.minimum !== undefined || constraints.maximum !== undefined || constraints.integer)) {
    throw new SchemaConversionError(`${path}: numeric constraints require a number or integer type.`);
  }
  if (fieldType !== "short_text" && fieldType !== "email" && fieldType !== "date" && constraints?.pattern) {
    throw new SchemaConversionError(`${path}: pattern requires a text field.`);
  }
  if (fieldType !== "multiple_choice" && constraints && (constraints.minItems !== undefined || constraints.maxItems !== undefined)) {
    throw new SchemaConversionError(`${path}: item-count constraints require an array field.`);
  }
  if (fieldType !== "short_text" && fieldType !== "email" && fieldType !== "date" && constraints && (constraints.minLength !== undefined || constraints.maxLength !== undefined)) {
    throw new SchemaConversionError(`${path}: length constraints require a string field.`);
  }

  fields.push({
    fieldId: newIdClient("fld_"),
    type: fieldType,
    label: String(raw.title ?? fieldName),
    description: typeof raw.description === "string" ? raw.description : null,
    required,
    options,
    ratingMax: null,
    placeholder: null,
    conditionalRule: null,
    constraints,
  });
  if (fields.length > MAX_FIELDS_PER_FORM) {
    throw new SchemaConversionError(`Schema exceeds form limit of ${MAX_FIELDS_PER_FORM} fields.`);
  }
}

export function schemaToFormDefinition(input: string): FormDefinition {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new SchemaConversionError("Enter valid JSON.");
  }
  const root = record(parsed);
  const rootProperties = record(root?.properties);
  if (!root || root.type !== "object" || !rootProperties) {
    throw new SchemaConversionError("Root schema must be an object with properties.");
  }
  unsupportedKeys(root, ROOT_KEYWORDS, "$root");
  assertNoAdditionalProperties(root, "$root");
  const requiredNames = stringList(root.required, "$root.required");
  assertRequiredProperties(requiredNames, rootProperties, "$root.required");
  const required = new Set(requiredNames);
  const fields: FormField[] = [];
  for (const [name, value] of Object.entries(rootProperties)) {
    const property = record(value);
    if (!property) throw new SchemaConversionError(`$.properties.${name}: expected an object.`);
    fieldFor(property, String(property.title ?? name), `$.properties.${name}`, required.has(name), fields);
  }
  const result = formDefinitionSchema.safeParse({
    title: typeof root.title === "string" ? root.title : "Imported JSON Schema",
    description: typeof root.description === "string" ? root.description : null,
    fields,
  });
  if (!result.success) throw new SchemaConversionError(result.error.issues[0]?.message ?? "Schema cannot be represented as a form.");
  return result.data;
}

function keyFor(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((part, index) => index === 0 ? part.toLowerCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join("") || "field";
}

export function formToJsonSchema(definition: FormDefinition): JsonObject {
  const properties: JsonObject = {};
  const required: string[] = [];
  const used = new Set<string>();
  for (const field of definition.fields) {
    const base = keyFor(field.label);
    let key = base;
    for (let suffix = 2; used.has(key); suffix++) key = `${base}${suffix}`;
    used.add(key);

    const constraints = field.constraints ?? {};
    let property: JsonObject;
    if (field.type === "single_choice") {
      property = { type: "string", enum: (field.options ?? []).map((option) => option.label) };
    } else if (field.type === "multiple_choice") {
      property = {
        type: "array",
        items: { type: "string", enum: (field.options ?? []).map((option) => option.label) },
      };
      if (constraints.minItems !== undefined) property.minItems = constraints.minItems;
      if (constraints.maxItems !== undefined) property.maxItems = constraints.maxItems;
    } else if (field.type === "number") {
      property = { type: constraints.integer ? "integer" : "number" };
      if (constraints.minimum !== undefined) property.minimum = constraints.minimum;
      if (constraints.maximum !== undefined) property.maximum = constraints.maximum;
    } else {
      property = { type: "string" };
      if (field.type === "email") property.format = "email";
      if (field.type === "date") property.format = "date";
      if (constraints.minLength !== undefined) property.minLength = constraints.minLength;
      if (constraints.maxLength !== undefined) property.maxLength = constraints.maxLength;
      if (constraints.pattern !== undefined) property.pattern = constraints.pattern;
    }
    if (field.label) property.title = field.label;
    if (field.description) property.description = field.description;
    properties[key] = property;
    if (field.required) required.push(key);
  }
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: definition.title,
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  };
}
