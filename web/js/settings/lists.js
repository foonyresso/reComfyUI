// Which samplers and schedulers the base settings offer. What is switched off is kept in recomfyHidden.
import { options } from "../workflow.js";
import { settings } from "../options.js";
import { t } from "../lang/index.js";

const hidden = JSON.parse(localStorage.recomfyHidden ?? "{}");
const root = document.getElementById("lists");

async function build(key, input, title) {
  const select = document.querySelector(`select[data-key="${key}"]`);
  const names = await options("KSampler", input);
  const off = new Set(hidden[key]);

  // Puts the switched-on names into the list of the base settings.
  function apply() {
    const automatic = select.options[0];
    select.replaceChildren(automatic, ...names.filter(n => !off.has(n)).map(n => new Option(n)));
    select.value = settings()[key] ?? "";
    if (select.selectedIndex < 0) { // the chosen one was switched off
      select.value = "";
      select.dispatchEvent(new Event("input"));
    }
  }

  function store() {
    hidden[key] = [...off];
    localStorage.recomfyHidden = JSON.stringify(hidden);
    apply();
  }

  const switches = names.map(name => {
    const label = document.createElement("label");
    label.className = "toggle";
    const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: !off.has(name) });
    box.setAttribute("role", "switch");
    box.addEventListener("change", () => { box.checked ? off.delete(name) : off.add(name); store(); });
    label.append(name, box);
    return label;
  });

  const head = document.createElement("h3");
  head.append(title);
  for (const [text, on] of [[t("Усі"), true], [t("Жодного"), false]]) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: text });
    button.addEventListener("click", () => {
      off.clear();
      if (!on) for (const name of names) off.add(name);
      for (const label of switches) label.querySelector("input").checked = on;
      store();
    });
    head.append(button);
  }

  const list = document.createElement("div");
  list.append(head, ...switches);
  apply();
  return list;
}

Promise.all([build("sampler", "sampler_name", t("Семплери")), build("scheduler", "scheduler", t("Розклади (schedulers)"))])
  .then(lists => root.replaceChildren(...lists))
  .catch(() => { root.textContent = t("ComfyUI не відповідає. Перевір, чи він запущений."); });
