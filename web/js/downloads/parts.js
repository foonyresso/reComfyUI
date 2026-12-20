// Small pieces shown both in the notice and in the Files tab.
import { t, locale } from "../lang/index.js";

export const size = bytes => bytes < 1e5 ? `${Math.ceil(bytes / 1000)} ${t("КБ")}`
  : `${(bytes / 1e6).toLocaleString(locale, { maximumFractionDigits: 1 })} ${t("МБ")}`;

export function element(tag, props = {}, ...children) {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}

export const link = (url, text) => element("a", { href: url, target: "_blank", rel: "noreferrer", textContent: text });

const ERRORS = {
  network: "Не вдалося скачати. Перевір інтернет.",
  damaged: "Файл прийшов пошкодженим. Спробуй ще раз.",
  disk: "Не вдалося записати файл на диск.",
};

// What is happening with a catalog item: the progress or the error, or nothing.
export const progress = item => item.done !== null ? t("Завантажую… {0}%", Math.floor(item.done / item.size * 100))
  : item.error ? t(ERRORS[item.error]) : "";
