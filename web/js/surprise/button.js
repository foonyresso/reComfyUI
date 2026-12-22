// The "Surprise me" button: a random character goes into the last prompt field. The old text can be brought back.
import { promptFields, setPromptFields } from "../prompt/editor.js";
import { surprise } from "./generate.js";

const [go, back] = ["surprise-go", "surprise-back"].map(id => document.getElementById(id));
const editors = document.getElementById("editors");
const KEEP = 30;
// history: the prompt box (its fields) before and after each press; at: which of them is shown; memory: see pick.js.
const state = { memory: {}, history: [], at: 0, ...JSON.parse(localStorage.recomfySurprise ?? "{}") };

function show() {
  localStorage.recomfySurprise = JSON.stringify(state);
  back.hidden = state.history.length < 2;
  back.classList.toggle("end", state.at === 0);
}

let turns = 0;
go.addEventListener("click", () => {
  const now = promptFields();
  const { text } = surprise(state.memory);
  const next = [...now.slice(0, -1), text];
  // What the user has written since the last press is kept in the place of the text it grew from.
  state.history = [...state.history.slice(0, state.at), now, next].slice(-KEEP);
  state.at = state.history.length - 1;
  setPromptFields(next);
  show();
  go.firstElementChild.style.rotate = `${++turns * 90}deg`;
});

function step(by) {
  const to = state.at + by;
  if (!state.history[to]) return false;
  state.history[state.at] = promptFields();
  state.at = to;
  setPromptFields(state.history[to]);
  show();
  return true;
}
back.addEventListener("click", event => step(event.shiftKey ? 1 : -1));

// Ctrl/Cmd+Z right after a press takes it back too; once the user types, the field's own undo works as usual.
let untouched = false;
go.addEventListener("click", () => { untouched = true; });
back.addEventListener("click", () => { untouched = true; });
editors.addEventListener("input", event => { if (event.isTrusted) untouched = false; });
editors.addEventListener("keydown", event => {
  if (!untouched || event.code !== "KeyZ" || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (step(event.shiftKey ? 1 : -1)) event.preventDefault();
});

show();
