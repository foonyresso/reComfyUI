// The language of the interface: English unless the user chose Ukrainian. The Ukrainian text is the key; English is the dictionary beside this file.
import en from "./en.js";

export const lang = localStorage.recomfyLang === "uk" ? "uk" : "en";
export const locale = lang;
const words = lang === "en" ? en : {};

// {0}, {1}… are filled with the other arguments.
export const t = (text, ...values) => (words[text] ?? text).replace(/\{(\d)\}/g, (_, i) => values[i]);

export function setLang(next) {
  localStorage.recomfyLang = next;
  location.reload();
}
