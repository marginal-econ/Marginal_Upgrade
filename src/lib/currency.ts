/**
 * Multi-Currency Engine for Marginal Cambridge Economics (9708).
 * Provides live currency conversion, localized symbols, formatting,
 * persistence, and multi-currency matrix representations for students and administrators.
 */

export type CurrencyCode = "USD" | "INR" | "GBP" | "EUR" | "SGD" | "AED" | "CAD" | "AUD";

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  flag: string;
  rateAgainstUsd: number; // 1 USD = X target currency
  symbolPosition: "prefix" | "suffix";
  sampleRegion: string;
}

export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  USD: {
    code: "USD",
    symbol: "$",
    name: "US Dollar",
    flag: "🇺🇸",
    rateAgainstUsd: 1.0,
    symbolPosition: "prefix",
    sampleRegion: "Global / Americas / International",
  },
  INR: {
    code: "INR",
    symbol: "₹",
    name: "Indian Rupee",
    flag: "🇮🇳",
    rateAgainstUsd: 85.0,
    symbolPosition: "prefix",
    sampleRegion: "India & South Asia",
  },
  GBP: {
    code: "GBP",
    symbol: "£",
    name: "British Pound",
    flag: "🇬🇧",
    rateAgainstUsd: 0.79,
    symbolPosition: "prefix",
    sampleRegion: "United Kingdom & British Int'l Schools",
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    name: "Euro",
    flag: "🇪🇺",
    rateAgainstUsd: 0.92,
    symbolPosition: "prefix",
    sampleRegion: "European Union & International Schools",
  },
  SGD: {
    code: "SGD",
    symbol: "S$",
    name: "Singapore Dollar",
    flag: "🇸🇬",
    rateAgainstUsd: 1.35,
    symbolPosition: "prefix",
    sampleRegion: "Singapore (Cambridge Singapore-Cambridge GCE)",
  },
  AED: {
    code: "AED",
    symbol: "AED ",
    name: "UAE Dirham",
    flag: "🇦🇪",
    rateAgainstUsd: 3.67,
    symbolPosition: "prefix",
    sampleRegion: "Dubai, Abu Dhabi & Middle East",
  },
  CAD: {
    code: "CAD",
    symbol: "CA$",
    name: "Canadian Dollar",
    flag: "🇨🇦",
    rateAgainstUsd: 1.38,
    symbolPosition: "prefix",
    sampleRegion: "Canada",
  },
  AUD: {
    code: "AUD",
    symbol: "AU$",
    name: "Australian Dollar",
    flag: "🇦🇺",
    rateAgainstUsd: 1.55,
    symbolPosition: "prefix",
    sampleRegion: "Australia & Oceania",
  },
};

export const CURRENCY_LIST = Object.values(SUPPORTED_CURRENCIES);

export const DEFAULT_CURRENCY: CurrencyCode = "INR";

const STORAGE_KEY = "marginal_currency_preference";

/**
 * Convert a base INR amount (e.g. ₹299, ₹499, ₹599) to the target currency.
 * Preserves exact integer INR amounts for UPI payments, and accurately converts
 * to USD, GBP, EUR, SGD, AED, CAD, AUD at configured exchange rates.
 */
export function convertFromInr(amountInInr: number, targetCurrency: CurrencyCode): number {
  if (amountInInr === 0) return 0;
  if (targetCurrency === "INR") {
    return Math.round(amountInInr);
  }
  const meta = SUPPORTED_CURRENCIES[targetCurrency] || SUPPORTED_CURRENCIES.USD;
  const usd = amountInInr / SUPPORTED_CURRENCIES.INR.rateAgainstUsd;
  const raw = usd * meta.rateAgainstUsd;
  return Math.round(raw * 100) / 100;
}

/**
 * Format an INR base amount in the target currency with proper symbol and decimals.
 */
export function formatCurrencyFromInr(
  amountInInr: number,
  currencyCode: CurrencyCode = DEFAULT_CURRENCY,
  options?: { showFree?: boolean; compact?: boolean },
): string {
  if (amountInInr === 0 && options?.showFree) {
    return "Free";
  }

  const meta = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES.INR;
  const converted = convertFromInr(amountInInr, currencyCode);
  const isWhole = Math.abs(converted % 1) < 0.005;

  const formattedNumber =
    currencyCode === "INR" || isWhole
      ? Math.round(converted).toLocaleString(currencyCode === "INR" ? "en-IN" : undefined, {
          maximumFractionDigits: 0,
        })
      : converted.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

  if (meta.symbolPosition === "suffix") {
    return `${formattedNumber} ${meta.symbol.trim()}`;
  }
  return `${meta.symbol}${formattedNumber}`;
}

/**
 * Clean localized integer/charm rounding when converting from a USD base amount
 * (used for legacy/institutional USD-denominated packages).
 */
export function convertFromUsd(amountInUsd: number, targetCurrency: CurrencyCode): number {
  if (amountInUsd === 0) return 0;
  const meta = SUPPORTED_CURRENCIES[targetCurrency] || SUPPORTED_CURRENCIES.USD;
  const raw = amountInUsd * meta.rateAgainstUsd;

  if (targetCurrency === "INR") {
    if (raw < 1000) {
      return Math.round(raw / 10) * 10;
    }
    const hundreds = Math.round(raw / 100) * 100;
    return hundreds > 100 ? hundreds - 1 : hundreds;
  }

  if (targetCurrency === "AED") {
    return Math.round(raw);
  }

  return Math.round(raw);
}

/**
 * Format a USD base amount in the target currency with proper symbol and grouping.
 */
export function formatCurrencyAmount(
  amountInUsd: number,
  currencyCode: CurrencyCode = DEFAULT_CURRENCY,
  options?: { showFree?: boolean; compact?: boolean },
): string {
  if (amountInUsd === 0 && options?.showFree) {
    return "Free";
  }

  const meta = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES.USD;
  const converted = convertFromUsd(amountInUsd, currencyCode);

  const formattedNumber = converted.toLocaleString(currencyCode === "INR" ? "en-IN" : undefined, {
    maximumFractionDigits: 0,
  });

  if (meta.symbolPosition === "suffix") {
    return `${formattedNumber} ${meta.symbol.trim()}`;
  }
  return `${meta.symbol}${formattedNumber}`;
}

export interface MultiCurrencyBreakdownItem {
  code: CurrencyCode;
  symbol: string;
  flag: string;
  name: string;
  amount: number;
  formatted: string;
}

/**
 * Returns the INR-based price calculated simultaneously across all supported currencies.
 */
export function getAllCurrencyBreakdownsFromInr(amountInInr: number): MultiCurrencyBreakdownItem[] {
  return CURRENCY_LIST.map((meta) => {
    const amount = convertFromInr(amountInInr, meta.code);
    return {
      code: meta.code,
      symbol: meta.symbol,
      flag: meta.flag,
      name: meta.name,
      amount,
      formatted: formatCurrencyFromInr(amountInInr, meta.code),
    };
  });
}

/**
 * Returns a USD-based price calculated across all supported currencies.
 */
export function getAllCurrencyBreakdowns(amountInUsd: number): MultiCurrencyBreakdownItem[] {
  return CURRENCY_LIST.map((meta) => {
    const amount = convertFromUsd(amountInUsd, meta.code);
    return {
      code: meta.code,
      symbol: meta.symbol,
      flag: meta.flag,
      name: meta.name,
      amount,
      formatted: formatCurrencyAmount(amountInUsd, meta.code),
    };
  });
}

/**
 * Browser-side currency retrieval with localStorage fallback.
 */
export function getStoredCurrency(): CurrencyCode {
  if (typeof window === "undefined") return DEFAULT_CURRENCY;
  try {
    const val = localStorage.getItem(STORAGE_KEY) as CurrencyCode | null;
    if (val && val in SUPPORTED_CURRENCIES) {
      return val;
    }
  } catch {
    // Ignore localStorage access issues
  }
  return DEFAULT_CURRENCY;
}

/**
 * Browser-side currency persistence + event dispatch for instant multi-component reactivity.
 */
export function setStoredCurrency(code: CurrencyCode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, code);
    window.dispatchEvent(new CustomEvent("marginal:currency-changed", { detail: { currency: code } }));
  } catch {
    // Ignore
  }
}
