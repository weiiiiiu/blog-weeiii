import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { getDateParts } from "lib/date";
import { siteInfo } from "site.config";
import { useHydrated } from "./use-hydrated";

const shortMonths = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Hook for internationalized date formatting
 * Uses useTranslation internally to subscribe to language changes
 */
export function useDateI18n() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const hydrated = useHydrated();
  const timeZone = hydrated
    ? undefined
    : (siteInfo.timeZone ?? "Asia/Shanghai");

  /**
   * Get English ordinal suffix (1st, 2nd, 3rd, 4th...)
   */
  const getEngOrdinalSuffix = useCallback((day: number) => {
    const s = ["th", "st", "nd", "rd"];
    const v = day % 100;
    return s[(v - 20) % 10] || s[v] || s[0];
  }, []);

  /**
   * Format date with i18n
   * @param d Date object
   * @param mode 'dateNatural' = "Jan 6th, 2026", 'dateYMD' = "2026-01-06"
   */
  const dateI18n = useCallback(
    (d: Date, mode: "dateYMD" | "dateNatural" = "dateNatural"): string => {
      const parts = getDateParts(d, timeZone);
      const year = Number(parts.year);
      const month = Number(parts.month);
      const day = Number(parts.day);
      const hour = Number(parts.hour);
      const minute = Number(parts.minute);
      if (mode !== "dateNatural" || lang !== "en") {
        return t(`ui.${mode}`, {
          year,
          month,
          day,
          hour,
          minute,
        });
      } else {
        return t(`ui.${mode}`, {
          year,
          month: shortMonths[month - 1],
          day,
          daySuffix: getEngOrdinalSuffix(day),
          hour,
          minute,
        });
      }
    },
    [t, lang, getEngOrdinalSuffix, timeZone],
  );

  return { dateI18n };
}

export default useDateI18n;
