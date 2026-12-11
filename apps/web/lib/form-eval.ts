import { compileSafePattern, type FormField, type FormDefinition } from "./form-schema";

/**
 * The single answer-shape + visibility + validation contract shared by the
 * editor preview, the public renderer, and (later) server-side submission
 * processing (BUILD-BRIEF: "Use one validation contract ... Conditional
 * rules ... must behave consistently in preview and the published form").
 */

/** Respondent answers keyed by fieldId. Choice answers use optionIds. */
export type AnswerValue = string | number | string[] | null;
export type AnswerMap = Record<string, AnswerValue | undefined>;

function toComparableNumber(value: AnswerValue): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function ruleMatches(field: FormField, rule: NonNullable<FormField["conditionalRule"]>, answers: AnswerMap): boolean {
  const source = answers[rule.fieldId];
  if (source === undefined || source === null) return false;

  switch (rule.operator) {
    case "eq":
      return String(source) === String(rule.value);
    case "neq":
      return String(source) !== String(rule.value);
    case "includes":
      return Array.isArray(source) && source.includes(String(rule.value));
    case "not_includes":
      return Array.isArray(source) && !source.includes(String(rule.value));
    case "lt":
    case "lte":
    case "gt":
    case "gte": {
      const n = toComparableNumber(source);
      const threshold = toComparableNumber(rule.value);
      if (n === null || threshold === null) return false;
      if (rule.operator === "lt") return n < threshold;
      if (rule.operator === "lte") return n <= threshold;
      if (rule.operator === "gt") return n > threshold;
      return n >= threshold;
    }
    default:
      return false;
  }
}

/** Visibility = every conditional rule of the field matches (no rule → visible). */
export function isFieldVisible(field: FormField, answers: AnswerMap): boolean {
  if (!field.conditionalRule) return true;
  return ruleMatches(field, field.conditionalRule, answers);
}

export type AnswerIssue = { fieldId: string; message: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function answerIssueForField(field: FormField, value: AnswerValue): string | null {
  const constraints = field.constraints ?? {};
  const empty =
    value === undefined ||
    value === null ||
    (typeof value === "string" && value === "") ||
    (Array.isArray(value) && value.length === 0);
  const blankString = typeof value === "string" && value.trim() === "";
  if (field.required && (empty || blankString)) return "This field is required.";
  if (empty && !(typeof value === "string" && constraints.pattern !== undefined)) {
    if (field.type === "multiple_choice" && constraints.minItems !== undefined && constraints.minItems > 0) {
      return `Select at least ${constraints.minItems} options.`;
    }
    if (typeof value === "string" && constraints.minLength !== undefined && value.length < constraints.minLength) {
      return `Use at least ${constraints.minLength} characters.`;
    }
    return null;
  }

  switch (field.type) {
    case "email":
      if (!EMAIL_PATTERN.test(String(value))) return "Enter a valid email address.";
      break;
    case "number": {
      const n = Number(value);
      if (!Number.isFinite(n)) return "Enter a number.";
      break;
    }
    case "date":
      if (!DATE_PATTERN.test(String(value))) return "Enter a valid date.";
      break;
    case "rating": {
      const n = Number(value);
      const max = field.ratingMax ?? 5;
      if (!Number.isInteger(n) || n < 1 || n > max) return `Rating must be 1–${max}.`;
      break;
    }
    case "single_choice": {
      const optionIds = (field.options ?? []).map((o) => o.optionId);
      if (!optionIds.includes(String(value))) return "Choose one of the listed options.";
      break;
    }
    case "multiple_choice": {
      const optionIds = new Set((field.options ?? []).map((o) => o.optionId));
      if (!Array.isArray(value) || value.some((v) => !optionIds.has(v))) {
        return "Choose only from the listed options.";
      }
      break;
    }
    default:
      break;
  }
  if (typeof value === "string") {
    if (constraints.minLength !== undefined && value.length < constraints.minLength) {
      return `Use at least ${constraints.minLength} characters.`;
    }
    if (constraints.maxLength !== undefined && value.length > constraints.maxLength) {
      return `Use no more than ${constraints.maxLength} characters.`;
    }
    if (constraints.pattern !== undefined) {
      try {
        if (!compileSafePattern(constraints.pattern).test(value)) return "Enter a value in the required format.";
      } catch {
        return "This field has an invalid format rule.";
      }
    }
  }
  if (field.type === "number") {
    const number = Number(value);
    if (constraints.integer && !Number.isInteger(number)) return "Enter a whole number.";
    if (constraints.minimum !== undefined && number < constraints.minimum) return `Enter a value of at least ${constraints.minimum}.`;
    if (constraints.maximum !== undefined && number > constraints.maximum) return `Enter a value no greater than ${constraints.maximum}.`;
  }
  if (Array.isArray(value)) {
    if (constraints.minItems !== undefined && value.length < constraints.minItems) {
      return `Select at least ${constraints.minItems} options.`;
    }
    if (constraints.maxItems !== undefined && value.length > constraints.maxItems) {
      return `Select no more than ${constraints.maxItems} options.`;
    }
  }

  return null;
}

/**
 * Validates answers against a definition: type shape, option membership,
 * and requiredness. Hidden required fields do not prevent submission
 * (BUILD-BRIEF) — visibility is evaluated per answer set.
 */
export function validationIssues(definition: FormDefinition, answers: AnswerMap): AnswerIssue[] {
  const issues: AnswerIssue[] = [];
  for (const field of definition.fields) {
    if (!isFieldVisible(field, answers)) continue;
    const message = answerIssueForField(field, answers[field.fieldId] ?? null);
    if (message) issues.push({ fieldId: field.fieldId, message });
  }
  return issues;
}
