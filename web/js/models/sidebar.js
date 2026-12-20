// The left menu of the Models tab: the active set. Checkpoint, VAE, text encoder and LoRAs that the generator uses.
import { loadLists, activeSet, saveSet } from "./store.js";
import { t } from "../lang/index.js";

const side = document.querySelector("#models .set");

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function picker(title, groups, current, onChange) {
  const select = element("select");
  select.append(new Option(t("Авто"), ""));
  for (const [label, kind, names] of groups) {
    if (!names?.length) continue;
    const group = element("optgroup", { label });
    for (const name of names) group.append(new Option(name, `${kind}|${name}`));
    select.append(group);
  }
  select.value = current ?? "";
  if (select.value !== (current ?? "")) select.value = ""; // the file is gone from the disk
  select.addEventListener("change", () => onChange(select.value));
  return element("label", {}, title, select);
}

async function render() {
  const lists = await loadLists();
  const set = activeSet();
  const checkpoint = set.checkpoint ? `${set.checkpoint.kind}|${set.checkpoint.name}` : "";
  const change = patch => saveSet({ ...activeSet(), ...patch });
  const loras = element("ul", { className: "loras" });
  for (const lora of set.loras) {
    const weight = element("input", { type: "number", min: "-2", max: "2", step: "0.05", value: lora.weight, title: t("Вага") });
    weight.addEventListener("change", () => {
      const next = activeSet();
      const found = next.loras.find(l => l.name === lora.name);
      if (found) found.weight = Number(weight.value) || 0;
      saveSet(next);
    });
    const remove = element("button", { type: "button", title: t("Прибрати"), textContent: "×" });
    remove.addEventListener("click", () => change({ loras: activeSet().loras.filter(l => l.name !== lora.name) }));
    loras.append(element("li", {}, element("span", { textContent: lora.name, title: lora.name }), weight, remove));
  }
  if (!set.loras.length) loras.append(element("li", { className: "none", textContent: t("Тут будуть LoRA з картки моделі") }));
  side.replaceChildren(
    element("h2", { textContent: t("Активний набір") }),
    picker(t("Чекпоінт"), [[t("Чекпоінти"), "checkpoints", lists.checkpoints], [t("Diffusion-моделі"), "diffusion_models", lists.diffusion_models]], checkpoint, value => {
      const [kind, ...name] = value.split("|");
      change({ checkpoint: value ? { kind, name: name.join("|") } : null });
    }),
    picker("VAE", [["VAE", "vae", lists.vae]], set.vae ? `vae|${set.vae}` : "", value => change({ vae: value.slice(4) || null })),
    picker(t("Текст-енкодер"), [[t("Текст-енкодери"), "text_encoders", lists.text_encoders]], set.textEncoder ? `text_encoders|${set.textEncoder}` : "", value => change({ textEncoder: value.slice(14) || null })),
    element("h3", { textContent: "LoRA" }),
    loras,
    element("p", { className: "note", textContent: t("«Авто» означає, що програма вибере сама. Модель і LoRA додаються з картки моделі.") }),
  );
}

addEventListener("recomfy:modelset", render);
export const renderSet = render;
