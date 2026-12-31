import { getIntlConfig } from "./config.js";
import { getCurrentLocale } from "./detection.js";
import { getMessages } from "./loader.js";
import { createTranslator } from "./translator.js";

/**
 * Resolves the active locale, loads its message catalog, and returns
 * ICU message, date, and relative time formatters for server-side usage.
 */
export async function getTranslation(
  localeOverride?: string,
  timeZoneOverride?: string,
) {
  const { default: defaultLocale, timeZone: defaultTimeZone } =
    await getIntlConfig();

  let locale = localeOverride;
  const timeZone = timeZoneOverride || defaultTimeZone;

  if (!locale) {
    try {
      locale = await getCurrentLocale();
    } catch (_e) {
      locale = defaultLocale;
    }
  }

  const activeLocale = locale || defaultLocale || "en";

  const messages = await getMessages(activeLocale);

  return createTranslator({ messages, locale: activeLocale, timeZone });
}
