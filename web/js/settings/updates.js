// The updates part of the General tab: the switch for the automatic check lives in index.html (a data-key field);
// here are the version, the manual check and the version the user chose to skip.
import { state, watch, check, version, skip, skipped, hasNewer } from "../updates/store.js";
import { t } from "../lang/index.js";

const [line, now, skippedLine, forget] = ["update-line", "update-now", "update-skipped", "update-forget"]
  .map(id => document.getElementById(id));

version();
watch(() => {
  const text = !state.checked ? "" : !state.reachable ? t("Не вдалося зв'язатися з GitHub.")
    : hasNewer() ? t("Є нова версія {0}", state.latest) : t("Це остання версія.");
  line.textContent = `${t("Версія {0}", state.version ?? "?")}${text ? ` · ${text}` : ""}`;
  skippedLine.hidden = !skipped();
  skippedLine.querySelector("span").textContent = t("Пропущена версія {0}", skipped());
});
now.addEventListener("click", () => check(true));
forget.addEventListener("click", () => skip(""));
