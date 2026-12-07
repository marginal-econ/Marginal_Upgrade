import { useEffect, useState, useCallback } from "react";
import {
  DEFAULT_CURRENCY,
  getStoredCurrency,
  setStoredCurrency,
  formatCurrencyAmount,
  formatCurrencyFromInr,
  convertFromUsd,
  convertFromInr,
  getAllCurrencyBreakdowns,
  getAllCurrencyBreakdownsFromInr,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type CurrencyMeta,
} from "@/lib/currency";

export function useCurrency() {
  const [currency, setCurrencyState] = useState<CurrencyCode>(DEFAULT_CURRENCY);

  useEffect(() => {
    setCurrencyState(getStoredCurrency());

    const handleCustomEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ currency: CurrencyCode }>;
      if (customEvent.detail?.currency) {
        setCurrencyState(customEvent.detail.currency);
      }
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key === "marginal_currency_preference" && event.newValue) {
        if (event.newValue in SUPPORTED_CURRENCIES) {
          setCurrencyState(event.newValue as CurrencyCode);
        }
      }
    };

    window.addEventListener("marginal:currency-changed", handleCustomEvent);
    window.addEventListener("storage", handleStorageEvent);

    return () => {
      window.removeEventListener("marginal:currency-changed", handleCustomEvent);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, []);

  const setCurrency = useCallback((code: CurrencyCode) => {
    setCurrencyState(code);
    setStoredCurrency(code);
  }, []);

  const meta: CurrencyMeta = SUPPORTED_CURRENCIES[currency] || SUPPORTED_CURRENCIES.INR;

  return {
    currency,
    setCurrency,
    meta,
    /** Format an INR-denominated price in the active display currency */
    format: (amountInInr: number, options?: { showFree?: boolean; compact?: boolean }) =>
      formatCurrencyFromInr(amountInInr, currency, options),
    /** Format a USD-denominated price in the active display currency */
    formatUsd: (amountInUsd: number, options?: { showFree?: boolean; compact?: boolean }) =>
      formatCurrencyAmount(amountInUsd, currency, options),
    /** Convert an INR-denominated price to the active display currency */
    convert: (amountInInr: number) => convertFromInr(amountInInr, currency),
    /** Convert a USD-denominated price to the active display currency */
    convertUsd: (amountInUsd: number) => convertFromUsd(amountInUsd, currency),
    allBreakdowns: (amountInInr: number) => getAllCurrencyBreakdownsFromInr(amountInInr),
    allBreakdownsUsd: (amountInUsd: number) => getAllCurrencyBreakdowns(amountInUsd),
    supportedCurrencies: SUPPORTED_CURRENCIES,
  };
}
