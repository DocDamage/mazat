import { languages, resolveLanguage } from "./languages.js";
export { languages, resolveLanguage };
const tables = import.meta.glob("./locales/*.json", {
  eager: true,
  import: "default",
});
let choice = "system";
try {
  choice = localStorage.getItem("mazat-language") || choice;
} catch {}
if (!Object.hasOwn(languages, choice)) choice = "system";
export const languageChoice = () => choice;
let messages;
export function t(key) {
  if (Object.hasOwn(messages, key)) return messages[key];
  if (typeof key === "string" && /^Tone \d+$/.test(key))
    return t("Tone") + key.slice(4);
  return key;
}
export function applyLanguage() {
  const lang = choice === "system"
    ? resolveLanguage(navigator.languages, navigator.language)
    : choice;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  messages = tables["./locales/" + lang + ".json"] ?? {};
  document.documentElement.lang = lang;
  document.title = "Mazat · " + t("Character Studio");
}
applyLanguage();
export function setLanguage(value) {
  if (value !== "system" && !Object.hasOwn(languages, value)) return;
  choice = value;
  try {
    localStorage.setItem("mazat-language", value);
  } catch {}
  applyLanguage();
}
// Capture only the app's static labels before populating projects and asset names.
// Reapply these bindings in place so switching languages preserves edits and focus.
export function bindLabels(root) {
  const bindings = [];
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.nodeType === Node.TEXT_NODE) {
      const key = n.data.trim();
      if (key && !n.parentElement.matches("script,style,textarea"))
        bindings.push(() => {
          n.data = t(key);
        });
    } else {
      for (const attr of ["title", "aria-label", "placeholder"]) {
        const key = n.getAttribute(attr);
        if (key) {
          const hotkey = key.match(/^(Undo|Redo)( \(Ctrl.*\))$/);
          bindings.push(() =>
            n.setAttribute(attr, hotkey ? t(hotkey[1]) + hotkey[2] : t(key)),
          );
        }
      }
    }
  }
  const update = () => {
    for (const fn of bindings) fn();
  };
  update();
  return update;
}
