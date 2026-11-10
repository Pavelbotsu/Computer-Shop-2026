import { INT32_MAX, PRODUCT_TYPES, type Product, type ProductType } from "./types";

// Real runtime validation of untrusted data (e.g. parsed JSON).
// Casting JSON to the Product type would not check anything.

const FIELDS = ["id", "code", "name", "type", "price", "amount", "description", "date", "image"] as const;
const CODE_RE = /^[A-Z0-9]{10}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/;
const IMAGE_RE = /^\/images\/products\/[a-z0-9-]+\.(webp|png|jpe?g|svg)$/;
const MAX_DESCRIPTION = 500;

export class ProductValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: string[]) {
    super(`Invalid product data: ${issues.length} issue(s), first: ${issues[0]}`);
    this.name = "ProductValidationError";
    this.issues = issues;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isIntInRange(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
}

/** String with well-formed Unicode (no lone surrogates) and without U+0000. */
export function isCleanText(value: unknown): value is string {
  return typeof value === "string" && value.isWellFormed() && !value.includes("\u0000");
}

/**
 * Exact format YYYY-MM-DDTHH:mm:ss.sssZ, year 0001–9999, a date that exists
 * (no 30 February) and an identical round trip through toISOString().
 * Date.parse alone would accept many other formats and roll over bad days.
 */
export function isUtcTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1 || year > 9999) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return date.toISOString() === value;
}

function checkProduct(raw: unknown, at: string, issues: string[]): Product | null {
  if (!isPlainObject(raw)) {
    issues.push(`${at}: expected an object`);
    return null;
  }
  const start = issues.length;

  for (const key of Object.keys(raw)) {
    if (!(FIELDS as readonly string[]).includes(key)) issues.push(`${at}: unknown field "${key}"`);
  }

  const { id, code, name, type, price, amount, description, date, image } = raw;

  if (!isIntInRange(id, 1, INT32_MAX)) issues.push(`${at}.id: integer 1..${INT32_MAX} required`);
  if (typeof code !== "string" || !CODE_RE.test(code)) issues.push(`${at}.code: 10 characters A-Z/0-9 required`);
  if (!isCleanText(name) || name.trim().length === 0) issues.push(`${at}.name: non-empty valid text required`);
  if (typeof type !== "string" || !(PRODUCT_TYPES as readonly string[]).includes(type)) {
    issues.push(`${at}.type: one of ${PRODUCT_TYPES.join(", ")} required`);
  }
  if (!isIntInRange(price, 0, INT32_MAX)) issues.push(`${at}.price: integer 0..${INT32_MAX} (grosze) required`);
  if (!isIntInRange(amount, 0, INT32_MAX)) issues.push(`${at}.amount: integer 0..${INT32_MAX} required`);
  if (!isCleanText(description) || description.length > MAX_DESCRIPTION) {
    issues.push(`${at}.description: valid text up to ${MAX_DESCRIPTION} characters required`);
  }
  if (!isUtcTimestamp(date)) issues.push(`${at}.date: existing UTC date YYYY-MM-DDTHH:mm:ss.sssZ required`);
  if (typeof image !== "string" || !IMAGE_RE.test(image)) issues.push(`${at}.image: local /images/products/ URL required`);

  if (issues.length > start) return null;
  return Object.freeze({
    id: id as number,
    code: code as string,
    name: name as string,
    type: type as ProductType,
    price: price as number,
    amount: amount as number,
    description: description as string,
    date: date as string,
    image: image as string,
  });
}

/**
 * Validates a whole data set: every record plus uniqueness of id and code.
 * Returns new frozen objects (input is not modified) or throws
 * ProductValidationError with the full list of problems.
 */
export function validateProducts(data: unknown): readonly Product[] {
  if (!Array.isArray(data)) throw new ProductValidationError(["root: expected an array"]);

  const issues: string[] = [];
  const result: Product[] = [];
  const seenIds = new Set<number>();
  const seenCodes = new Set<string>();

  data.forEach((raw, index) => {
    const product = checkProduct(raw, `[${index}]`, issues);
    if (!product) return;
    if (seenIds.has(product.id)) issues.push(`[${index}].id: duplicate id ${product.id}`);
    if (seenCodes.has(product.code)) issues.push(`[${index}].code: duplicate code ${product.code}`);
    seenIds.add(product.id);
    seenCodes.add(product.code);
    result.push(product);
  });

  if (issues.length > 0) throw new ProductValidationError(issues);
  return Object.freeze(result);
}
