// The parts every character shares: its own words for colours and motif, clothes, the camera, and the choice of what to
// tell. `makeKit()` ties them to one memory and one source of chance.
import { expand } from "../dynamic.js";
import { picker, list } from "./pick.js";
import { GRAMMAR } from "./banks/grammar.js";
import { write } from "./sentences.js";
import { MOTIFS } from "./banks/motifs.js";
import * as looks from "./banks/looks.js";

const COLOURED = /\b(white|black|red|gold|golden|silver|grey|blue|green|pink|two-coloured|colour blocks|rainbow|jade|bone|pearl|brass|ruby|obsidian|copper|glass|amber|turquoise|iron|crystal|coral|diamond)\b/;
// What cannot be seen when the picture ends at the knees or at the waist.
const UNSEEN = { all: /^$/, knees: /feet|foot|ankle|toe|heel|shoe|step\b/, waist: /feet|foot|ankle|toe|heel|shoe|step\b|leg|knee|hip|floor|tail|thigh|ground/ };
const last = text => text.replace(/ (with|on|at|worn|over|under|across|in|of|made|hanging|draped|slipping|pushed|tied) .*/, "").split(" ").pop();
const article = text => text.replace(/\b([Aa]) (?=\(?(?:[aeiou]|hourglass))(?!\(?(?:one\b|uni|use))/g, "$1n ");
const words = text => text.split(/\s+/).filter(Boolean).length;

// "f:=leather coat~v" -> what it is, who wears it, whether it brings its own colour, what it leaves bare.
function garment(text) {
  const [, sex, own, name, marks] = text.match(/^(?:([fm]):)?(=?)([^~]*)((?:~\w)*)$/);
  return { sex, own: Boolean(own), name: name.trim(), has: mark => marks.includes(`~${mark}`) };
}

// How long the description is. The names repeat, so the middle comes more often than the ends.
const LENGTHS = { flash: [14, 26], short: [30, 52], medium: [58, 92], long: [95, 125], epic: [130, 170] };
const LENGTH_BAG = ["flash", "flash ", "short", "short ", "short  ", "medium", "medium ", "medium  ", "long", "long ", "epic"];
// What the picture is about: these parts are told first, the others may be left out.
const FOCUS = {
  face: { face: 4, hair: 3, light: 1.5, clothes: .4, place: .4 }, fashion: { clothes: 3, motif: 1.5, hair: 1.2, place: .5 },
  action: { pose: 3, hands: 3, motion: 5, camera: 3, power: 1.5, face: .5, place: .7 }, place: { place: 5, light: 2.5, effect: 2, face: .4, clothes: .5 },
  magic: { power: 5, effect: 2.5, light: 2, motif: 2, clothes: .6 }, motif: { motif: 7, clothes: 1.2, face: .8 },
  story: { hands: 4, friend: 6, place: 2.5, pose: 2, clothes: .5 }, body: { body: 4, bare: 4, pose: 2, hair: 1.3, place: .5 },
  camera: { camera: 5, light: 3, motion: 1.5, clothes: .6 }, even: {},
};

export function makeKit(memory, rnd, plan) {
  const { chance, any, pick, tell: from } = picker(memory, rnd);
  const tell = name => from(GRAMMAR, name);
  const palette = pick("palette", looks.PALETTES);
  const colours = any(palette.sets);
  const motif = pick("motif", MOTIFS);
  const paint = text => text.replace(/%([abc])/g, (_, c) => colours["abc".indexOf(c)]).replace(/%s/g, motif.one).replace(/%p/g, motif.many);

  // Clothes, from the outermost and highest down. `see`: all, knees or waist. `no`: what the body has no place for.
  // Answers { core: what covers the body and is always told, extra: the rest, bare, dressed }.
  function dress(wear, { sex, mode = "full", no = "", see = "all", suit = false, trim = () => pick("detail", looks.DETAILS) }) {
    const core = [], extra = [];
    const bare = new Set();
    const used = new Set();
    const barred = new Set([...no.split(" "), ...(mode === "full" ? [] : ["one", "bottom", "thigh", "legs", "feet"]),
      ...(see === "waist" ? ["bottom", "thigh", "legs", "feet", "waist"] : see === "knees" ? ["feet"] : [])]);
    const take = slot => {
      if (barred.has(slot)) return null;
      const text = pick(`wear-${slot}`, (wear[slot] ?? []).filter(option => {
        const g = garment(option);
        return (!g.sex || g.sex === sex) && !used.has(last(g.name));
      }));
      if (!text) return null;
      const g = garment(text);
      used.add(last(g.name));
      for (const mark of "smack") if (g.has(mark)) bare.add(mark);
      return g;
    };
    // The leading colour comes most often, but never twice in a row.
    let tinted = -1;
    const tint = () => {
      const x = rnd();
      const next = x < .5 ? 0 : x < .8 ? 1 : 2;
      tinted = next === tinted ? (next + 1) % 3 : next;
      return colours[tinted];
    };
    const say = (g, detail = 0) => {
      const plain = paint(g.name);
      const text = g.own || /%/.test(g.name) || COLOURED.test(g.name.split(" with ")[0]) || chance(.12) ? plain : `${tint()} ${plain}`;
      return !g.own && chance(detail) && !/ (with|over|under|worn|slipping|hanging|draped|open|tied|and|fixed|like) /.test(` ${g.name} `)
        ? `${text} ${trim()}` : text;
    };
    const more = (slot, order) => { const g = take(slot); if (g) extra.push({ order, text: say(g), as: ["legs", "feet"].includes(slot) ? "clothes" : "things" }); return g; };

    if (mode === "bits") { // things without a need for clothes
      ["head", "neck", "waist", "back"].forEach((slot, i) => more(slot, i));
      return { core, extra, bare };
    }
    more("head", 0);
    const outer = chance(.55) ? take("outer") : null;
    const one = chance(suit ? 1 : .42) ? take("one") : null;
    const top = one ? null : take("top");
    const hides = outer?.has("x");
    if (hides) bare.clear();
    // With an ordinary coat on, bare arms and shoulders are hidden; a cape or a slipping coat leaves them.
    if (outer && !outer.has("v") && !/off|elbows|hanging/.test(outer.name)) { bare.delete("s"); bare.delete("a"); }
    const bottom = one || hides ? null : take("bottom");
    // "top layer" and so on only now and then, when there really are layers.
    const layered = outer && bottom && !hides && chance(.3);
    const layer = (g, detail, name) => { const text = say(g, detail); return layered ? `${text} as the ${name} layer` : text; };
    if (outer) (hides || layered ? core : extra).push({ order: 1, text: layer(outer, .3, "top") });
    if (!hides && (one ?? top)) core.push({ order: 2, text: layer(one ?? top, .3, "middle") });
    more("neck", 3);
    if (bottom) core.push({ order: 4, text: layer(bottom, .25, "bottom") });
    more("waist", 5);
    const legsBare = (bottom ?? one)?.has("k");
    if (legsBare && chance(.6)) more("thigh", 6);
    if (legsBare && chance(.5)) {
      const legs = more("legs", 7);
      if (legs && /tights|stocking|hose|leggings|thigh-high/.test(legs.name)) bare.delete("k");
    }
    const hand = more("hand", 8);
    more("feet", 9);
    if (chance(.4)) more("back", 10);
    const covered = Boolean(one || hides || top && (bottom || mode === "upper" || see === "waist"));
    return { core, extra, bare, dressed: covered, gloved: Boolean(hand && /glove|mitten|gauntlet|bandage/.test(hand.name)) };
  }

  const PARTS = { s: ["bare shoulders", "exposed shoulders", "one bare shoulder", "bare back and shoulders"], m: ["bare midriff", "exposed stomach", "toned bare waist"],
    c: ["exposed collarbones", "open neckline", "bare neck"], k: ["bare legs", "long bare legs", "bare thighs", "exposed knees"], a: ["bare forearms", "bare arms"] };
  const bareParts = ({ bare, gloved }, see) => [...bare].filter(mark => !(mark === "k" && see === "waist") && !(mark === "a" && gloved))
    .map(mark => pick(`bare-${mark}`, PARTS[mark]));

  const visible = (options, see) => options.filter(text => !UNSEEN[see].test(text));
  // Where the picture ends, and the camera. Moving characters get the wilder views.
  function camera(see, wild) {
    const crop = tell({ all: "cropAll", knees: "cropKnees", waist: "cropWaist" }[see]);
    const view = tell(chance(wild ? .75 : .2) ? "cameraWild" : "cameraCalm");
    // Which side of the body is seen is always said.
    return { crop, view: /side|profile|behind|front|angle|above|below|level|top-down|bird|corner of the room/.test(view) ? view : `${tell("orient")}, ${view}` };
  }
  const soft = text => `(${text}:${pick("weight", ["0.4", "0.5", "0.6", "0.7", "0.8"])})`;

  // parts: { as: its place in sentences.js, text, about: a key of FOCUS, w: how much it asks to be told; no w: always }.
  // Takes the parts in a random order that follows the focus until the description is long enough.
  function compose(parts, who) {
    const [low, high] = LENGTHS[plan.length];
    const target = low + rnd() * (high - low);
    const focus = FOCUS[plan.focus];
    const real = parts.filter(part => part.text);
    const chosen = real.filter(part => part.w === undefined);
    let size = chosen.reduce((sum, part) => sum + words(part.text), 0);
    const queue = real.filter(part => part.w !== undefined)
      .map(part => ({ part, turn: Math.log(1 - rnd()) / (part.w * (focus[part.about] ?? 1)) })).sort((a, b) => b.turn - a.turn);
    for (const { part } of queue) {
      if (size >= target) break;
      if (size + words(part.text) > high + 4) continue;
      chosen.push(part);
      size += words(part.text);
    }
    const seen = new Set();
    const told = real.filter(part => chosen.includes(part)).map(part => {
      const text = expand(paint(part.text).replace(/\s+/g, " ").trim(), { seed: Math.floor(rnd() * 2 ** 32) });
      return { as: part.as, text: text.split(", ").filter(piece => piece && !seen.has(piece) && seen.add(piece)).join(", ") };
    }).filter(part => part.text);
    return article(write(told, who, { chance, pick }));
  }

  return { chance, any, pick, tell, list, paint, palette, motif, dress, bareParts, visible, camera, soft, compose };
}

// Length and focus are drawn once, before the variants of one press are made.
export function outline(memory, rnd) {
  const { pick } = picker(memory, rnd);
  return { length: pick("length", LENGTH_BAG).trim(), focus: pick("focus", Object.keys(FOCUS)) };
}
