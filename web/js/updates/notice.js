// The card at the right edge: a new version exists, or an update was installed and ComfyUI must restart.
import { state, watch, check, install, dismiss, restart } from "./store.js";
import { element } from "../downloads/parts.js";
import { settings } from "../options.js";
import { t } from "../lang/index.js";

const card = element("aside", { id: "update", className: "glass", hidden: true });
card.setAttribute("aria-live", "polite");
document.body.append(card);

const button = (text, run, className = "") => {
  const made = element("button", { type: "button", className, textContent: text });
  made.addEventListener("click", run);
  return made;
};
const ignore = () => button(t("Ігнорувати"), dismiss);

const views = {
  available: () => [
    element("h2", { textContent: t("Є нова версія {0}", state.latest) }),
    element("p", { textContent: t("Встановлена {0}. Оновити розширення зараз?", state.version) }),
    element("div", { className: "buttons" }, button(t("Оновити"), install, "get"), ignore())],
  working: () => [
    element("h2", { textContent: t("Оновлюю…") }),
    element("p", { textContent: t("Не закривай ComfyUI.") })],
  failed: () => [
    element("h2", { textContent: t("Не вдалося оновити") }),
    element("p", { textContent: t("Перевір інтернет. Якщо розширення в git і там є свої зміни, оновлення не торкається їх.") }),
    element("div", { className: "buttons" }, button(t("Спробувати ще"), install, "get"), ignore())],
  updated: () => [
    element("h2", { textContent: t("Оновлено до {0}", state.version) }),
    element("p", { textContent: state.manual ? t("Автоматично перезапустити не вийшло. Перезапусти ComfyUI сам.")
      : t("Щоб зміни набули чинності, треба перезапустити ComfyUI.") }),
    element("div", { className: "buttons" }, button(t("Перезапустити ComfyUI"), restart, "get"), ignore())],
  restarting: () => [
    element("h2", { textContent: t("Перезапускаю ComfyUI…") }),
    element("p", { textContent: t("Сторінка оновиться сама.") })],
};

watch(() => {
  const view = views[state.step];
  card.hidden = !view;
  if (view) card.replaceChildren(...view());
});

if (settings().updateCheck ?? true) check();
else if (sessionStorage.recomfyUpdated) check(); // a finished update still waits for its restart
