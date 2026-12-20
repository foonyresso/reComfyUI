// The left menu of the Models tab: the active set as layers, like in a photo editor. Each layer is a picture
// and a name; the "+" on a model's tile adds one, the cross takes it out. LoRAs also have a weight.
import { activeSet, saveSet, localInfo, sized } from "./store.js";
import { openCard } from "./card.js";
import { t } from "../lang/index.js";

const side = document.querySelector("#models .set");

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function layer(kind, name, remove, weight) {
  const thumb = el("span", { className: "thumb" });
  localInfo(kind, name).then(data => {
    const first = data.images?.find(i => !i.video);
    if (first) thumb.replaceChildren(el("img", { src: sized(first.url, 100), alt: "" }));
  });
  const open = el("button", { type: "button", className: "open", title: name }, thumb, el("span", { className: "name", textContent: name.replace(/\.[^.\\/]+$/, "").split(/[\\/]/).pop() }));
  open.addEventListener("click", () => openCard(kind, name, () => localStorage.recomfyModelsBlur !== "0"));
  const close = el("button", { type: "button", className: "remove", title: t("Прибрати"), textContent: "×" });
  close.addEventListener("click", remove);
  const item = el("li", { className: "layer" }, el("div", { className: "head" }, open, close));
  if (weight) item.append(weight);
  return item;
}

function group(title, layers) {
  return el("section", {}, el("h3", { textContent: title }),
    el("ul", {}, ...(layers.length ? layers : [el("li", { className: "none", textContent: t("Авто") })])));
}

function render() {
  const set = activeSet();
  const change = patch => saveSet({ ...activeSet(), ...patch });
  const single = (kind, name, key) => name ? [layer(kind, name, () => change({ [key]: null }))] : [];
  const loras = set.loras.map(lora => {
    // A slider from -10 to 10 with the number at its end; both change the same weight.
    const slider = el("input", { type: "range", min: "-10", max: "10", step: "0.1", value: lora.weight, title: t("Вага") });
    const number = el("input", { type: "number", min: "-10", max: "10", step: "0.1", value: lora.weight, title: t("Вага") });
    const apply = value => {
      const next = activeSet();
      const found = next.loras.find(l => l.name === lora.name);
      if (found) found.weight = Math.min(10, Math.max(-10, Math.round((Number(value) || 0) * 100) / 100));
      saveSet(next);
    };
    slider.addEventListener("input", () => { number.value = slider.value; });
    slider.addEventListener("change", () => apply(slider.value));
    number.addEventListener("change", () => apply(number.value));
    return layer("loras", lora.name, () => change({ loras: activeSet().loras.filter(l => l.name !== lora.name) }), el("div", { className: "weight" }, slider, number));
  });
  side.replaceChildren(
    el("h2", { textContent: t("Активний набір") }),
    group(t("Чекпоінт"), set.checkpoint ? [layer(set.checkpoint.kind, set.checkpoint.name, () => change({ checkpoint: null }))] : []),
    group("VAE", single("vae", set.vae, "vae")),
    group(t("Текст-енкодер"), single("text_encoders", set.textEncoder, "textEncoder")),
    group("LoRA", loras),
    el("p", { className: "note", textContent: t("«Авто» означає, що програма вибере сама. Додавай моделі кнопкою «+» на плитці.") }),
  );
}

addEventListener("recomfy:modelset", render);
export const renderSet = render;
