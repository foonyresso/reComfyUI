// "Surprise me": invents one character and writes the prompt. No language model: word banks, rules that keep the parts
// together (no hair for a skull, no shoes for a tail, no fog under water) and a memory of what came up lately.
// Pure: no page access, so tests/surprise.mjs runs it with plain Node.
//
// The form (asked for by the user): three short lines (who and what covers the head; the face from the gaze on, with one
// softened detail; the build and its trait), an empty line, one paragraph (framing, pose, surroundings, clothes, bare
// parts, background, light).
import { expand } from "../dynamic.js";
import { picker, list } from "./pick.js";
import { BEINGS } from "./banks/beings.js";
import * as body from "./banks/bodies.js";
import * as looks from "./banks/looks.js";
import * as glam from "./banks/glamour.js";
import { ALL_WORLDS } from "./banks/worlds.js";

export const GLAMOUR = .72; // the share of striking game-like characters; the rest is anybody at all

// Outfits of the main direction show skin, so they stay out of the snow and the water.
const GLAMOUR_WORLDS = ALL_WORLDS.filter(world => !["arctic", "candy", "village", "deepsea"].includes(world.id));
// Outside in open space everybody wears a suit.
const VACUUM = { head: ["=clear bubble helmet"], outer: ["hooded emergency cape~v"], top: ["padded pressure suit top"],
  one: ["bulky pressure suit with stripes", "slim flight suit with patches"] };
// The build line always speaks of a grown body, so no prompt leaves the age to the model.
export const GROWN = /tall|broad|long|heavy|muscular|statuesque|powerful|massive|big|full|curvy|strong|lanky|large|huge|sturdy|bulky|stocky|thick|colossal|mountain|heroic|monumental|athletic|toned|hourglass|barrel/;
const COUNT = { f: "1girl", m: "1boy", x: "1other" };
const COLOURED = /\b(white|black|red|gold|golden|silver|grey|blue|green|pink|two-coloured|colour blocks|rainbow)\b/;
// What cannot be seen when the picture ends at the knees or at the waist.
const UNSEEN = { all: /^$/, knees: /feet|foot|ankle|toe|heel|shoes|step\b/, waist: /feet|foot|ankle|toe|heel|shoes|step\b|leg|knee|hip|floor|tail/ };
const last = text => text.replace(/ (with|on|at|worn|over|under|across|in|of|made|hanging|draped|slipping|pushed|tied) .*/, "").split(" ").pop();
const article = text => text.replace(/\b([Aa]) (?=[aeiou])(?!one\b|uni|use)/g, "$1n ");

// "f:=leather coat~v" -> what it is, who wears it, whether it brings its own colour, what it leaves bare.
function garment(text) {
  const [, sex, own, name, marks] = text.match(/^(?:([fm]):)?(=?)([^~]*)((?:~\w)*)$/);
  return { sex, own: Boolean(own), name: name.trim(), has: mark => marks.includes(`~${mark}`) };
}

export function surprise(memory = {}, rnd = Math.random) {
  const { chance, any, pick } = picker(memory, rnd);

  const palette = pick("palette", looks.PALETTES);
  const colours = any(palette.sets);
  const paint = text => text.replace(/%([abc])/g, (_, c) => colours["abc".indexOf(c)]);

  // Clothes, from the outermost and highest down. `see`: all, knees or waist. `no`: what the body has no place for.
  function dress(wear, { sex, mode = "full", no = "", see = "all", glamour = false, suit = false }) {
    const out = [];
    const bare = new Set();
    const used = new Set();
    const barred = new Set([...no.split(" "), ...(mode === "full" ? [] : ["one", "bottom", "thigh", "legs", "feet"]),
      ...(see === "waist" ? ["bottom", "thigh", "legs", "feet"] : see === "knees" ? ["feet"] : [])]);
    const take = (slot, p = 1, fits = () => true) => {
      if (barred.has(slot) || !chance(p)) return null;
      const options = (wear[slot] ?? []).filter(text => {
        const g = garment(text);
        return (!g.sex || g.sex === sex) && fits(g) && !used.has(last(g.name));
      });
      const text = pick(`wear-${slot}`, options);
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
      const text = g.own || /%/.test(g.name) || COLOURED.test(g.name.split(" with ")[0]) ? plain : `${tint()} ${plain}`;
      return !g.own && chance(detail) && !/ (with|over|under|worn|slipping|hanging|draped|open|tied|and|fixed|like) /.test(` ${g.name} `)
        ? `${text} ${pick("detail", looks.DETAILS)}` : text;
    };
    const add = (g, detail) => { if (g) out.push(say(g, detail)); return g; };

    if (mode === "bits") { // things without a need for clothes
      for (const slot of ["head", "neck", "waist", "back"]) add(take(slot, .55));
      return { out, bare };
    }
    add(take("head", glamour ? .7 : .6));
    const outer = take("outer", glamour ? .65 : .6);
    const one = take("one", suit ? 1 : .34);
    const top = one ? null : take("top");
    const layers = [];
    if (outer) { layers.push(say(outer, .3)); if (outer.has("x")) bare.clear(); }
    if (outer?.has("x")) { /* closed: what is under it cannot be seen */ }
    else layers.push(say(one ?? top, .35));
    // With an ordinary coat on, bare arms and shoulders are hidden; a cape or a slipping coat leaves them.
    if (outer && !outer.has("v") && !/off|elbows|hanging/.test(outer.name)) { bare.delete("s"); bare.delete("a"); }
    const bottom = one || outer?.has("x") ? null : take("bottom");
    const names = ["top layer", bottom ? "middle layer" : "bottom layer"];
    const count = layers.length + (bottom ? 1 : 0);
    layers.forEach((text, i) => out.push(count > 1 ? `${text}${/top$/.test(text) ? " worn as the" : ""} ${names[i]}` : text));
    add(take("neck", .6));
    const legsBare = (bottom ?? one)?.has("k");
    const long = (bottom ?? one)?.has("l") || outer?.has("x");
    if (bottom) out.push(`${say(bottom, .3)} bottom layer`);
    add(take("waist", .6));
    if (legsBare) add(take("thigh", .65));
    const legs = legsBare || (!glamour && !long && bottom && /knee|short|skirt/.test(bottom.name)) ? take("legs", glamour ? .55 : .75) : null;
    if (legs) { out.push(`${say(legs)} on the legs`); if (/tights|stocking|hose|leggings|thigh-high/.test(legs.name)) bare.delete("k"); }
    const hand = add(take("hand", glamour ? .65 : .45));
    const feet = take("feet");
    if (feet) out.push(/^bare/.test(feet.name) ? say(feet) : `${say(feet)} on the feet`);
    add(take("back", .28));
    const covered = Boolean(one || outer?.has("x") || top && (bottom || mode === "upper" || see === "waist"));
    return { out, bare, dressed: covered, gloved: Boolean(hand && /glove|mitten|gauntlet|bandage/.test(hand.name)) };
  }

  const bareParts = ({ bare, gloved }, see, max) => {
    const parts = [];
    if (bare.has("s")) parts.push("bare shoulders");
    if (bare.has("m")) parts.push("bare midriff");
    if (bare.has("c")) parts.push("exposed collarbones");
    if (bare.has("k") && see !== "waist") parts.push(see === "all" ? "bare legs" : "bare thighs");
    if (bare.has("a") && !gloved) parts.push("bare forearms");
    return parts.slice(0, max);
  };

  // A pose that this place and this frame allow. Returns the pose and whether the body is on the move.
  function posed(poses, place, see) {
    const kinds = Object.keys(poses).filter(kind =>
      place.air ? kind === "air" || kind === "move" && !poses.air : kind !== "air"
        && (!["sit", "lean", "lie"].includes(kind) || !/%at/.test(poses[kind][0]) || place[kind])
        && (see === "all" || !["move", "lie", "low"].includes(kind)));
    const kind = pick("pose-kind", kinds.length ? kinds : [Object.keys(poses)[0]]);
    const seen = poses[kind].filter(text => !UNSEEN[see].test(text));
    const text = pick(`pose-${kind}`, seen.length ? seen : poses[kind]).replace("%at", place[kind] ? pick(`at-${kind}`, place[kind]) : "");
    return { text: text.replace(/ +/g, " ").trim(), kind, moving: kind === "move" || kind === "air", down: kind === "lie" };
  }

  const visible = (options, see) => options.filter(text => !UNSEEN[see].test(text));
  // Hands that are already busy in the pose do not hold anything.
  const busy = pose => /arms|hands|chin|elbow|one arm/.test(pose.text);
  const wet = place => place.l === "sea";
  const withPlace = place => ({ ...place, bg: place.bg.filter(Boolean) });
  const light = (place, bank) => pick(`light-${place.l}`, bank ?? list(place.l.replace(/ /g, ";")).flatMap(kind => looks.LIGHT[kind]));
  const effect = place => pick("effect", place.air || /in|space|neon/.test(place.l)
    ? looks.EFFECTS.filter(text => !looks.DRY_EFFECTS.test(text) || !place.air && !/frost|petals|ash|fog/.test(text)) : looks.EFFECTS);
  const soft = text => `(${text}:${pick("weight", ["0.4", "0.5", "0.6", "0.7", "0.8"])})`;

  let first, face, build, scene, plan;

  if (chance(GLAMOUR)) {
    const sex = chance(.68) ? "f" : "m";
    const type = pick("type", glam.TYPES);
    const style = pick("style", glam.ALL_STYLES);
    const role = pick("role", style.roles);
    const place = withPlace(chance(.45) ? pick("splash", glam.SPLASH) : pick("place", pick("world", GLAMOUR_WORLDS).places.filter(place => !place.air)));
    const frame = pick("frame", looks.FRAMES.filter(f => !/distant|seen from slightly behind|doorway/.test(f.id) && (f.see !== "waist" || chance(.6))));
    const pose = posed(glam.POSES, place, frame.see);
    const active = !busy(pose) && (!pose.moving || role.moving);
    const worn = dress(style.wear, { sex, see: frame.see, glamour: true });
    const [tone, cut] = [pick("g-hair", glam.HAIR.colour), pick(`g-cut-${sex}`, glam.HAIR[sex])];
    const hair = / (with|fading|and) /.test(tone) ? `${cut}, ${tone} hair colour` : `${tone} ${cut}`;
    first = [COUNT[sex], `${type.kind} ${body.NOUNS[sex]} with ${pick("g-skin", type.id === "g-darkelf" ? glam.SKIN.filter(text => /dark|ebony|bronze|ash/.test(text)) : glam.SKIN)}`, hair, type.crown];
    face = [pick("g-gaze", glam.GAZE), pick("g-eyes", glam.EYES), soft(pick("g-soft", glam.SOFT)), pick(`g-face-${sex}`, glam.FACE[sex])];
    if (chance(.6)) face.push(pick(`g-face-${sex}`, glam.FACE[sex]));
    build = [pick(`g-build-${sex}`, glam.BUILD[sex]), type.trait || pick(`g-trait-${sex}`, glam.TRAIT[sex])];
    scene = [frame.id, pose.text, active && role.action, pick("do", visible(place.do, frame.see)), chance(.6) && pick("power", visible(glam.POWER, frame.see)),
      ...worn.out, ...bareParts(worn, frame.see, 3), place.at, chance(.6) && pick("bg", place.bg), light(place, place.l === "splash" || chance(.4) ? glam.LIGHT : null),
      chance(.6) && effect(place)];
    plan = { mode: "glamour", being: type.id, sex, world: place.world ?? "splash", style: style.id, role: role.id, place: place.at, pose: pose.text, palette: palette.id, dressed: worn.dressed };
  } else {
    // At most two in five may be human-like.
    const like = chance(.3);
    const group = pick("group", [...new Set(BEINGS.filter(b => Boolean(b.like) === like).map(b => b.group))]);
    const being = pick("being", BEINGS.filter(b => Boolean(b.like) === like && b.group === group));
    const sex = being.sex ?? (being.plan !== "biped" && being.wear === "gear" || being.wear === "none" ? "" : pick("sex", list((being.sexes ?? "f m x").replace(/ /g, ";"))));
    const beast = being.group === "beast";
    const fits = place => (!wet(place) || being.swim) && (!being.sea || place.w) && (!being.big || !/in/.test(place.l.split(" ")))
      && (!place.air || body.POSES[being.plan].air);
    const worlds = ALL_WORLDS.filter(world => world.places.some(fits) && (!world.sea || being.swim));
    const world = pick("world", worlds);
    const place = withPlace(chance(.1) && !being.sea ? pick("studio", looks.STUDIO) : pick("place", world.places.filter(fits)));
    const frame = pick("frame", beast || being.plan !== "biped" ? looks.FRAMES.filter(f => f.see === "all") : looks.FRAMES);
    const role = !beast && being.hands !== 0 && being.sexes !== "x" ? pick("role", world.roles) : null;
    const pose = posed(body.POSES[being.plan], place, frame.see);

    let action = null;
    if (beast) action = chance(.6) && pick("beast-action", body.BEAST_ACTIONS.filter(text => !place.air || !/water|campfire|mist|lantern|paper|moss|candles|reflection|ground|flower|step/.test(text)));
    else if (being.hands !== 0 && !pose.down) action = !busy(pose) && role && (!pose.moving || role.moving) && chance(.75) ? role.action
      : pose.moving || /arm|hand|elbow|wings/.test(pose.text) ? null : pick("idle", body.IDLE.filter(text => !being.no.includes("head") || !/lips|ear|eyes|yawn|head|chin/.test(text)));

    const ageOf = beast ? "beast" : being.age ?? (being.mech ? "machine" : "person");
    const age = being.id.startsWith("head-") || being.id === "mech-knight" || !chance(ageOf === "person" ? .3 : .7) ? "" : pick(`age-${ageOf}`, body.AGES[ageOf]);
    const name = `${sex === "x" && being.like ? "androgynous " : ""}${age} ${being.name.replace("mer%n", sex === "f" ? "mermaid" : "merman").replace("%n", body.NOUNS[sex] ?? (being.like ? "person" : "figure")).trim()}`.trim();
    const skin = being.skin?.length ? pick("skin", being.skin) : being.skin ? "" : pick("skin", body.SKIN);
    const covered = pick("cover", being.cover);
    const cut = covered === "hair" ? pick("hair-kind", ["long", "long ", "short", "short ", "none"]).trim() : "";
    const cover = !cut ? covered : cut === "none" ? pick("hair-none", body.HAIR.none) : `${pick("hair", body.HAIR.colour)} ${pick(`hair-${cut}`, body.HAIR[cut])}`;

    const count = !sex ? "no humans, solo" : beast || being.sexes === "x" ? "no humans, solo" : COUNT[sex];
    first = [count, skin ? `${name} with ${skin}` : name, cover, !being.like && role && role.id];
    if (being.like && role) first[1] = `${name} ${role.id} with ${skin}`;
    const own = Boolean(being.marks?.length);
    const gaze = being.gaze ? pick("gaze-head", being.gaze) : beast ? pick("gaze-beast", body.FACE.beastGaze) : pick("gaze", body.FACE.gaze.filter(text => cut || !/one eye closed|cross-eyed|brows|tearful/.test(text)));
    const eyes = being.eyes ? pick("eyes", being.eyes) : pick("eyes", body.FACE.eyes);
    face = [gaze, eyes, soft(being.soft ? pick("soft", being.soft) : cut ? pick("soft", body.FACE.soft)
      : pick("soft-other", ["half-lowered eyelids", "faint highlights in the eyes", "slightly open mouth", "soft shadow over the face", "tired wrinkles around the eyes", "faint scars on the face"]))];
    if (own) face.push(pick("marks", being.marks));
    if (being.like && !(own && chance(.4))) face.push(sex === "m" && chance(.4) && being.id !== "dwarf" ? pick("beard", body.FACE.beard) : pick("face", body.FACE.marks));
    const shape = pick("build", being.build ?? body.BUILDS[being.plan] ?? (beast ? body.BUILDS.beast : body.BUILDS.biped));
    build = [sex && !GROWN.test(shape) ? `tall ${shape}` : shape, pick("trait", being.trait ?? body.TRAITS)];

    const worn = beast ? { out: being.wear === "none" ? [] : [pick("gear", body.BEAST_GEAR), chance(.35) && pick("gear", body.BEAST_GEAR)], bare: new Set() }
      : dress(place.l === "space" && place.air ? { ...world.wear, ...VACUUM } : world.wear, { sex, suit: place.l === "space" && place.air === 1, mode: being.wear, no: being.no, see: frame.see });
    const parts = [...bareParts(worn, frame.see, being.plan === "biped" && cut ? 2 : 0), being.show && pick("show", being.show.filter(text => frame.see !== "waist" || !/tail|hoo[fv]|paw|feet|toes|talon|leg/.test(text))),
      being.like && !worn.gloved && !being.show && chance(.6) && pick("hands", body.HANDS)];
    const friends = place.air ? looks.COMPANIONS[/space/.test(place.l) ? "space" : "sea"] : place.l === "studio" ? looks.COMPANIONS.studio : looks.COMPANIONS.air;
    scene = [frame.id, pose.text, action, pick("do", visible(place.do, frame.see)), chance(.4) && pick("friend", friends), ...worn.out, ...parts,
      place.at, pick("bg", place.bg), chance(.25) && place.bg.length > 1 && pick("bg", place.bg), light(place), chance(.7) && effect(place)];
    plan = { mode: "random", being: being.id, sex, world: world.id, role: role?.id, place: place.at, pose: pose.text, palette: palette.id, dressed: worn.dressed };
  }

  const join = parts => {
    const text = [...new Set(parts.filter(Boolean).map(part => paint(part).replace(/\s+/g, " ").trim()))].join(", ");
    return article(expand(text, { seed: Math.floor(rnd() * 2 ** 32) }));
  };
  return { text: `${join(first)}.\n${join(face)}.\n${join(build)}.\n\n${join(scene)}`, plan };
}
