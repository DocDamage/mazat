export const languages = {
  en: "English",
  ja: "日本語",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  es: "Español",
  "pt-BR": "Português (Brasil)",
  ko: "한국어",
  tr: "Türkçe",
  id: "Bahasa Indonesia",
  hi: "हिन्दी",
  ar: "العربية",
};

export function resolveLanguage(locales, fallback) {
  const tags = Array.isArray(locales) ? locales : [locales];
  for (const tag of [...tags, fallback]) {
    if (typeof tag !== "string" || !tag.trim()) continue;
    let locale;
    try {
      locale = new Intl.Locale(tag.trim().replaceAll("_", "-"));
    } catch {
      continue;
    }
    const { language, script, region } = locale;
    if (language === "pt") return "pt-BR";
    if (language === "zh") {
      if (script === "Hant" || script === "Hans") return "zh-" + script;
      return ["TW", "HK", "MO"].includes(region) ? "zh-Hant" : "zh-Hans";
    }
    if (Object.hasOwn(languages, language)) return language;
  }
  return "en";
}
