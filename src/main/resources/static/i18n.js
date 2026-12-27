import {translate} from "./translations.js?v=jiading1";
export {translate as translateEnglish};

const preference = "foodrescue.language";
let language = "zh-CN";
try {
  if (globalThis.localStorage?.getItem(preference) === "en") language = "en";
} catch {
  // The toggle still works for this page when storage is disabled.
}

export const isEnglish = () => language === "en";
export const t = (zh, en) => isEnglish() ? en : zh;
export const localize = value => isEnglish() && typeof value === "string" ? translate(value) : value;

export function toggleLanguage() {
  language = t("en", "zh-CN");
  try {
    globalThis.localStorage?.setItem(preference, language);
  } catch {
    // Private browsing and restrictive storage settings can block writes.
  }
}

// Read labels at render time so changing the language never changes the keys
// used by the API, forms, or filters.
export function labels(pairs) {
  return Object.defineProperties({}, Object.fromEntries(
    Object.entries(pairs).map(([key, [zh, en]]) =>
      [key, {enumerable: true, get: () => t(zh, en)}])
  ));
}
