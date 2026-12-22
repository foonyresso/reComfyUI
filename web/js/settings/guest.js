// The "For a friend" tab: the switch, the port and the archive with the friend's program (see guest/ in the extension).
import { t } from "../lang/index.js";

const $ = name => document.getElementById(`guest-${name}`);
const [enabled, state, port, address, archive, key, note] = ["enabled", "state", "port", "address", "archive", "key", "note"].map($);
const controls = [enabled, port, address, archive, key];
const headers = { "X-reComfyUI": "1" };
let sure = false; // "Change the key" was pressed once

function show(now) {
  enabled.checked = now.enabled;
  port.value = now.port;
  address.value = now.address;
  state.textContent = !now.enabled ? t("Вимкнено. Ззовні ніхто не зайде.")
    : now.open ? t("Увімкнено. На роутері направ відкритий порт на {0}, порт {1} (TCP).", now.local || "?", now.port)
    : now.error === "port" ? t("Порт {0} зайнятий. Вибери інший.", now.port)
    : now.error === "cryptography" ? t("Бракує пакета cryptography. Він ставиться разом із ComfyUI-Manager.")
    : t("Не вдалося відкрити порт: {0}", now.error);
}

function calm() {
  sure = false;
  key.textContent = t("Змінити ключ");
}

async function ask(path = "", body) {
  const response = await fetch(`api/guest${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error(response.status);
  show(await response.json());
}

async function refresh() {
  calm();
  note.textContent = "";
  try {
    await ask();
    for (const control of controls) control.disabled = false;
  } catch {
    for (const control of controls) control.disabled = true;
    state.textContent = t("Доступно на комп'ютері з ComfyUI після його перезапуску");
  }
}

// `refused`: what to say when the value is not accepted; the saved one then comes back.
async function change(body, refused) {
  note.textContent = "";
  try { await ask("", body); } catch {
    await refresh();
    note.textContent = t(refused);
  }
}

enabled.addEventListener("change", () => change({ enabled: enabled.checked }, "Не вдалося зберегти налаштування."));
port.addEventListener("change", () => change({ port: Number(port.value) }, "Порт має бути від 1024 до 65535."));
address.addEventListener("change", () => change({ address: address.value }, "Адреса має бути такою: 203.0.113.5:8443"));

archive.addEventListener("click", async () => {
  if (!address.value) {
    note.textContent = t("Спершу впиши адресу для друга.");
    return address.focus();
  }
  archive.disabled = true;
  note.textContent = t("Готую архів. Це може зайняти кілька хвилин…");
  try {
    const response = await fetch("api/guest/archive", { method: "POST", headers });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? response.status);
    const url = URL.createObjectURL(await response.blob());
    Object.assign(document.createElement("a"), { href: url, download: "reComfy.zip" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    note.textContent = t("Архів готовий. Передай його лише другові: усередині ключ до твого ПК.");
  } catch (error) {
    note.textContent = t("Не вдалося створити архів: {0}", error.message);
  }
  archive.disabled = false;
});

key.addEventListener("click", async () => {
  if (!sure) {
    sure = true;
    key.textContent = t("Точно змінити?");
    return;
  }
  calm();
  try {
    await ask("/key", {});
    note.textContent = t("Ключ змінено. Створи новий архів для друга.");
  } catch { note.textContent = t("Не вдалося зберегти налаштування."); }
});
document.getElementById("settings").addEventListener("opened", refresh);
