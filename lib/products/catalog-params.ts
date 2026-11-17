import {
  PRODUCT_SORTS,
  PRODUCT_TYPES,
  STOCK_FILTERS,
  type ProductCriteria,
  type ProductSort,
  type StockFilter,
} from "./types";

// URL contract of /product-list (Lab 07). Pure functions — no React, no repository.

export const CATALOG_TYPES = ["all", ...PRODUCT_TYPES] as const;
export type CatalogType = (typeof CATALOG_TYPES)[number];

/** Settings shown by the filter controls; always complete (defaults filled in). */
export interface CatalogSettings {
  type: CatalogType;
  stock: StockFilter;
  sort: ProductSort;
}

export const DEFAULT_CATALOG_SETTINGS: CatalogSettings = { type: "all", stock: "all", sort: "name" };

export type CatalogParam = keyof CatalogSettings;
export type CatalogIssueReason = "empty" | "unknown" | "repeated";

export interface CatalogParamIssue {
  param: CatalogParam;
  reason: CatalogIssueReason;
  /** Raw value(s) from the URL, for the message. */
  received: string[];
}

/** Value shape of the awaited `searchParams` prop — a plain object, not URLSearchParams. */
export type SearchParamsRecord = Record<string, string | string[] | undefined>;

const ALLOWED: { [K in CatalogParam]: readonly CatalogSettings[K][] } = {
  type: CATALOG_TYPES,
  stock: STOCK_FILTERS,
  sort: PRODUCT_SORTS,
};

function readParam<K extends CatalogParam>(
  params: SearchParamsRecord,
  key: K,
  issues: CatalogParamIssue[],
): CatalogSettings[K] {
  const raw = params[key];
  const fallback = DEFAULT_CATALOG_SETTINGS[key];
  if (raw === undefined) return fallback; // missing → default, no message

  if (Array.isArray(raw)) {
    // ?type=gpu&type=cpu — ambiguous, even when both values are equal
    issues.push({ param: key, reason: "repeated", received: raw });
    return fallback;
  }
  if (raw === "") {
    issues.push({ param: key, reason: "empty", received: [raw] });
    return fallback;
  }
  const allowed = ALLOWED[key] as readonly string[];
  if (!allowed.includes(raw)) {
    // values are case-sensitive: "GPU" is unknown
    issues.push({ param: key, reason: "unknown", received: [raw] });
    return fallback;
  }
  return raw as CatalogSettings[K];
}

/**
 * Interprets the raw query object. Missing parameter → default. Empty, unknown or repeated
 * value of a known parameter → default + issue; other valid parameters are kept.
 * Unknown parameter names are ignored.
 */
export function parseCatalogSearchParams(params: SearchParamsRecord): {
  settings: CatalogSettings;
  issues: CatalogParamIssue[];
} {
  const issues: CatalogParamIssue[] = [];
  const settings: CatalogSettings = {
    type: readParam(params, "type", issues),
    stock: readParam(params, "stock", issues),
    sort: readParam(params, "sort", issues),
  };
  return { settings, issues };
}

/** Typed repository criteria from validated settings ("all" categories → no type filter). */
export function toProductCriteria(settings: CatalogSettings): ProductCriteria {
  return {
    type: settings.type === "all" ? undefined : settings.type,
    stock: settings.stock,
    sort: settings.sort,
  };
}

/** Canonical catalog URL; default values are left out, so "/product-list" means "all defaults". */
export function catalogHref(settings: CatalogSettings): string {
  const query = new URLSearchParams();
  for (const key of ["type", "stock", "sort"] as const) {
    if (settings[key] !== DEFAULT_CATALOG_SETTINGS[key]) query.set(key, settings[key]);
  }
  const text = query.toString();
  return text ? `/product-list?${text}` : "/product-list";
}

const PARAM_LABELS: Record<CatalogParam, { name: string; fallback: string }> = {
  type: { name: "kategorii", fallback: "wszystkie kategorie" },
  stock: { name: "dostępności", fallback: "wszystkie produkty" },
  sort: { name: "sortowania", fallback: "według nazwy" },
};

/** Short Polish message for the user, e.g. for ?type=gpu&type=cpu. */
export function describeIssue(issue: CatalogParamIssue): string {
  const { name, fallback } = PARAM_LABELS[issue.param];
  const reason =
    issue.reason === "repeated"
      ? `parametr „${issue.param}” podano ${issue.received.length} razy`
      : issue.reason === "empty"
        ? `pusta wartość „${issue.param}”`
        : `nieznana wartość „${issue.received[0]}”`;
  return `Pominięto błędne ustawienie ${name} (${reason}) — użyto wartości domyślnej: ${fallback}.`;
}
