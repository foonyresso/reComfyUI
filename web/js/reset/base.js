// The Reset button of the base settings. i2i and inpaint have their own part of the panel: it is reset only while it is shown.
import { addReset } from "./button.js";
import { setKeys } from "./fields.js";
import { BASE, SIZE, RATIO, I2I, INPAINT } from "./values.js";
import { chooseRatio } from "../size.js";

addReset(document.querySelector("#panel-base h2"), "Повернути типові базові налаштування і випадковий seed. Промпт і моделі не змінюються.", () => {
  const { mode } = document.body.dataset;
  setKeys(BASE);
  if (mode === "inpaint") return setKeys(INPAINT);
  chooseRatio(RATIO);
  setKeys(SIZE);
  if (mode === "i2i") setKeys(I2I);
});
