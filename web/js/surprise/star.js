// The main direction: a striking, alluring character like in mobile games. Always clothed, always a grown body.
import { GRAMMAR } from "./banks/grammar.js";
import * as glam from "./banks/glamour.js";
import { ALL_WORLDS } from "./banks/worlds.js";

// Outfits show skin, so they stay out of the snow and the water.
const WORLDS = ALL_WORLDS.filter(world => !["arctic", "candy", "village", "deepsea"].includes(world.id));

export function star(kit, plan) {
  const { chance, pick, tell, dress, visible } = kit;
  const sex = chance(.68) ? "f" : "m";
  const F = sex === "f" ? "F" : "M";
  const noun = sex === "f" ? "woman" : "man";

  // At most one unusual thing about the body; often there is none.
  let [kind, crown, tail] = ["", "", ""];
  const odd = pick("oddity", ["none", "none ", "none  ", "none   ", "animal", "animal ", "horns", "wings", "halo", "odd", "odd "]).trim();
  if (odd === "animal") {
    const animal = tell("animal");
    [kind, crown, tail] = [`${animal}-eared `, chance(.5) ? `${pick("ear", kit.list("large; torn; white; fluffy; black-tipped; pierced; drooping; upright"))} ${animal} ears` : "", `${tell("tail")} ${animal} tail`];
  } else if (odd === "horns") [kind, crown] = ["horned ", `${tell("hornKind")} horns`.replace("forehead horns", "horn on the forehead")];
  else if (odd === "wings") [kind, tail] = ["winged ", `${tell("wingKind")} wings`];
  else if (odd === "halo") crown = tell("halo");
  else if (odd === "odd") crown = tell("odd");

  // Everybody is busy with something: a pose with the legs in it and hands that act. Walking and plain standing are not in
  // the lists. How lively it is decides the pose, the camera and the traces of movement.
  const wild = chance(plan.focus === "action" ? .95 : .5);
  const see = pick("see", wild ? ["all", "all ", "all  ", "knees", "waist"] : ["all", "all ", "all  ", "knees", "knees ", "waist"]).trim();
  let { crop, view } = kit.camera(see, wild);
  const kindOfPose = wild ? "poseMove" : pick("rest", ["poseStand", "poseStand ", "poseLow"]).trim();
  let pose = see === "waist" ? tell("poseClose") : tell(kindOfPose);

  // Clothes: a ready style, or a set put together from cuts, cloths and things to wear.
  const ready = chance(.3) ? pick("style", glam.ALL_STYLES) : null;
  const worn = dress(ready?.wear ?? { head: [tell("headwear")], outer: [tell("outer")], one: [tell(`one${F}`)], top: [tell(`top${F}`)], bottom: [tell(`bottom${F}`)],
    neck: [tell("neckwear")], waist: [tell("waistwear")], thigh: [tell("thighwear")], legs: GRAMMAR.legwear, feet: GRAMMAR.footwear, hand: [tell("handwear")] },
  { sex, see, trim: () => tell("trim") });

  // No looking up a skirt, and nobody hangs upside down in one.
  const skirt = worn.core.some(item => /skirt|dress|gown|qipao|robe|shorts|playsuit|sarong|hot pants/.test(item.text));
  while (skirt && /low angle|ground-level|worm|upside-down/.test(view)) ({ view } = kit.camera(see, wild));
  while (skirt && /upside down|handstand|cartwheel|backflip|head first|breakdancing/.test(pose)) pose = see === "waist" ? tell("poseClose") : tell(kindOfPose);

  const role = ready && pick("role", ready.roles);
  const handsKind = pick("hands-kind", wild ? ["busyMove", "busyMove ", "busyMove  ", "arms", "gesture"] : ["busy", "busy ", "busy  ", "arms", "holding", "gesture"]).trim();
  const trade = role && (!wild || role.moving) && chance(.7);
  // Some poses need the hands themselves.
  const hands = /hand|rope|climbing|cartwheel|backflip|vaulting|lamp post/.test(pose) ? null : trade ? role.action : tell(handsKind);

  let place, near, far, light = tell("light");
  const where = pick("where", ["spot", "spot ", "spot  ", "spot   ", "backdrop", "world", "world ", "splash"]).trim();
  if (where === "spot") place = tell("spot");
  else if (where === "backdrop") place = tell("backdrop");
  else {
    const scene = where === "splash" ? pick("splash", glam.SPLASH) : pick("place", pick("world", WORLDS).places.filter(p => !p.air));
    [place, near, far] = [scene.at, pick("do", visible(scene.do, see)), scene.bg[0] && pick("bg", scene.bg)];
  }

  const [size, shape, soft] = [tell("size"), tell(`shape${F}`), tell("soft")];
  let gaze = tell("gaze");
  while (/profile|behind/.test(view) && /viewer/.test(gaze)) gaze = tell("gaze");
  const parts = [
    { as: "who", text: `${size} ${kind}${noun}` },
    { as: "build", text: shape },
    { as: "hair", text: tell(`hair${F}`) },
    { as: "skin", text: `${tell("skin")} skin`, about: "body", w: .5 },
    { as: "extra", text: crown, about: "motif", w: 2 },
    { as: "extra", text: tail, about: "body", w: 2 },
    { as: "extra", text: tell("mark"), about: "body", w: .7 },
    { as: "eyes", text: tell("eyes"), about: "face", w: 1.8 },
    { as: /^blowing/.test(soft) ? "kiss" : "face", text: kit.soft(soft), about: "face", w: 1.6 },
    { as: "face", text: tell(`face${F}`), about: "face", w: .9 },
    { as: "face", text: tell(`face${F}`), about: "face", w: .4 },
    { as: "pose", text: pose },
    { as: trade || handsKind !== "gesture" ? "held" : "gesture", text: hands },
    { as: "gesture", text: hands && !trade && !/both|bouquet/.test(hands) && /^(arms|holding)$/.test(handsKind) && kindOfPose === "poseStand" && tell("otherHand"), about: "hands", w: .9 },
    { as: "legs", text: kindOfPose === "poseStand" && see !== "waist" && !/leg|foot|feet|tiptoe|knee|heel|ankle|boot|hip/.test(pose) && tell("legs"), about: "pose", w: .9 },
    { as: "motion", text: wild && tell("motion"), about: "motion", w: 1.8 },
    { as: "gaze", text: gaze, about: "face", w: 2 },
    { as: "crop", text: crop },
    { as: "view", text: view },
    { as: "near", text: near, about: "place", w: .7 },
    { as: "power", text: tell("powerWay"), about: "power", w: .8 },
    { as: "friend", text: tell("friend"), about: "friend", w: .35 },
    ...[...worn.core.map(item => ({ ...item, as: "clothes" })), ...worn.extra.map(item => ({ as: "clothes", ...item, about: "clothes", w: .8 }))].sort((a, b) => a.order - b.order),
    ...kit.bareParts(worn, see).map(text => ({ as: "bare", text, about: "bare", w: .6 })),
    { as: "place", text: place, about: "place", w: 3 },
    { as: "place", text: far, about: "place", w: .6 },
    { as: "light", text: light, about: "light", w: 1.4 },
    { as: "effect", text: tell("effect"), about: "effect", w: .9 },
    { as: "effect", text: tell("effect"), about: "effect", w: .3 },
    { as: "scheme", text: `${kit.palette.id === "black" || kit.palette.id === "white" ? "%a" : "%a and %b"} colour scheme`, about: "light", w: .12 },
  ];
  return { parts, plan: { mode: "glamour", human: true, body: [size, shape], being: odd, sex, world: where, style: ready?.id ?? "own", place, pose, view, wild, dressed: worn.dressed } };
}
