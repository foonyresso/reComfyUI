// The smaller share: anybody at all, from bakers to jellyfish, in a world where everything fits together.
import { list } from "./pick.js";
import { BEINGS } from "./banks/beings.js";
import * as body from "./banks/bodies.js";
import * as looks from "./banks/looks.js";
import { ALL_WORLDS } from "./banks/worlds.js";
import { GROWN } from "./grown.js";

// Outside in open space everybody wears a suit.
const VACUUM = { head: ["=clear bubble helmet"], outer: ["hooded emergency cape~v"], top: ["padded pressure suit top"],
  one: ["bulky pressure suit with stripes", "slim flight suit with patches"] };
// Hands at work, unlike a gesture.
const TOOL = /^(?!snapping|covering|hugging both|rubbing|counting|pointing|making|tucking)\w+ing\b/;
// Hands that are already busy in the pose do not hold anything.
const busy = pose => /arms|hands|chin|elbow|one arm/.test(pose.text);

export function anybody(kit) {
  const { chance, pick } = kit;
  // A pose that this place and this frame allow. Returns the pose and whether the body is on the move.
  function posed(poses, place, see) {
    const kinds = Object.keys(poses).filter(kind =>
      place.air ? kind === "air" || kind === "move" && !poses.air : kind !== "air"
        && (!["sit", "lean", "lie"].includes(kind) || !/%at/.test(poses[kind][0]) || place[kind])
        && (see === "all" || !["move", "lie", "low"].includes(kind)));
    const kind = pick("pose-kind", kinds.length ? kinds : [Object.keys(poses)[0]]);
    const seen = kit.visible(poses[kind], see);
    const text = pick(`pose-${kind}`, seen.length ? seen : poses[kind]).replace("%at", place[kind] ? pick(`at-${kind}`, place[kind]) : "");
    return { text: text.replace(/ +/g, " ").trim(), kind, moving: kind === "move" || kind === "air", down: kind === "lie" };
  }

  const light = place => pick(`light-${place.l}`, list(place.l.replace(/ /g, ";")).flatMap(kind => looks.LIGHT[kind]));
  const effect = place => pick("effect", place.air || /in|space|neon/.test(place.l)
    ? looks.EFFECTS.filter(text => !looks.DRY_EFFECTS.test(text) || !place.air && !/frost|petals|ash|fog/.test(text)) : looks.EFFECTS);

  // At most two in five may be human-like.
  const like = chance(.3);
  const group = pick("group", [...new Set(BEINGS.filter(b => Boolean(b.like) === like).map(b => b.group))]);
  const being = pick("being", BEINGS.filter(b => Boolean(b.like) === like && b.group === group));
  const sex = being.sex ?? (being.plan !== "biped" && being.wear === "gear" || being.wear === "none" ? "" : pick("sex", list((being.sexes ?? "f m x").replace(/ /g, ";"))));
  const beast = being.group === "beast";
  const fits = place => (place.l !== "sea" || being.swim) && (!being.sea || place.w) && (!being.big || !/in/.test(place.l.split(" ")))
    && (!place.air || body.POSES[being.plan].air);
  const worlds = ALL_WORLDS.filter(world => world.places.some(fits) && (!world.sea || being.swim));
  const world = pick("world", worlds);
  const place = (chance(.1) && !being.sea ? pick("studio", looks.STUDIO) : pick("place", world.places.filter(fits)));
  const see = beast || being.plan !== "biped" ? "all" : pick("see-any", ["all", "all ", "all  ", "knees", "waist"]).trim();
  const role = !beast && being.hands !== 0 && being.sexes !== "x" ? pick("role", world.roles) : null;
  const pose = posed(body.POSES[being.plan], place, see);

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

  const own = Boolean(being.marks?.length);
  const gaze = being.gaze ? pick("gaze-head", being.gaze) : beast ? pick("gaze-beast", body.FACE.beastGaze)
    : pick("gaze", body.FACE.gaze.filter(text => cut || !/one eye closed|cross-eyed|brows|tearful/.test(text)));
  const softened = being.soft ? pick("soft", being.soft) : cut ? pick("soft", body.FACE.soft)
    : pick("soft-other", ["half-lowered eyelids", "faint highlights in the eyes", "slightly open mouth", "soft shadow over the face", "tired wrinkles around the eyes", "faint scars on the face"]);
  const shape = pick("build", being.build ?? body.BUILDS[being.plan] ?? (beast ? body.BUILDS.beast : body.BUILDS.biped));
  const worn = beast ? { core: [], bare: new Set(), extra: being.wear === "none" ? [] : [pick("gear", body.BEAST_GEAR), pick("gear", body.BEAST_GEAR)].map((text, order) => ({ text, order })) }
    : kit.dress(place.l === "space" && place.air ? { ...world.wear, ...VACUUM } : world.wear, { sex, suit: place.l === "space" && place.air === 1, mode: being.wear, no: being.no, see });
  const friends = place.air ? looks.COMPANIONS[/space/.test(place.l) ? "space" : "sea"] : place.l === "studio" ? looks.COMPANIONS.studio : looks.COMPANIONS.air;
  let { crop, view } = kit.camera(see, pose.moving);
  while (!beast && /low angle|ground-level|worm|upside-down/.test(view)) ({ view } = kit.camera(see, pose.moving));
  const bg = place.bg.filter(Boolean);
  const part = (as, text, about, w) => ({ as, text, about, w });
  const grown = sex && !GROWN.test(shape) ? `tall ${shape}` : shape;
  const parts = [
    { as: "who", text: name },
    { as: "skin", text: skin && `${skin}`, about: "body", w: 2.5 },
    { as: "hair", text: cover },
    { as: "role", text: role?.id, about: "hands", w: 1 },
    { as: "gaze", text: gaze, about: "face", w: 1.6 },
    { as: "eyes", text: being.eyes ? pick("eyes", being.eyes) : kit.tell("eyes"), about: "face", w: 1.6 },
    { as: "face", text: kit.soft(softened), about: "face", w: 1.6 },
    { as: "face", text: own && pick("marks", being.marks), about: "face", w: 1.2 },
    { as: "face", text: being.like && (sex === "m" && chance(.4) && being.id !== "dwarf" ? pick("beard", body.FACE.beard) : pick("face", body.FACE.marks)), about: "face", w: .7 },
    { as: "build", text: grown },
    { as: "extra", text: pick("trait", being.trait ?? body.TRAITS), about: "body", w: 2.2 },
    part("crop", crop), part("view", view), part("pose", pose.text), part(TOOL.test(action) ? "held" : "gesture", action),
    part("motion", pose.moving && !place.air && kit.tell("motion"), "motion", 1.4),
    part("near", pick("do", kit.visible(place.do, see)), "place", 1), part("friend", pick("friend", friends), "friend", .4),
    ...[...worn.core.map(item => ({ ...item, as: "clothes" })), ...worn.extra.map(item => ({ as: beast ? "things" : "clothes", ...item, about: "clothes", w: .9 }))].sort((a, b) => a.order - b.order),
    ...(being.plan === "biped" && cut ? kit.bareParts(worn, see) : []).map(text => part("bare", text, "bare", .5)),
    part("extra", being.show && pick("show", being.show.filter(text => see !== "waist" || !/tail|hoo[fv]|paw|feet|toes|talon|leg/.test(text))), "body", .7),
    part("extra", being.like && !worn.gloved && !being.show && pick("hands", body.HANDS), "body", .4),
    part("place", place.at, "place", 4), part("place", bg.length && pick("bg", bg), "place", .9), part("place", bg.length > 1 && pick("bg", bg), "place", .3),
    part("light", light(place), "light", 1.4), part("effect", effect(place), "effect", .9),
  ];
  return { parts, plan: { mode: "random", human: Boolean(being.like), body: [grown], being: being.id, sex, world: world.id, role: role?.id, place: place.at, pose: pose.text, view, wild: pose.moving, dressed: worn.dressed } };
}
