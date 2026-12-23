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

  // How lively it is decides the pose, the camera and the traces of movement.
  const wild = chance(plan.focus === "action" ? .95 : .5);
  const see = pick("see", wild ? ["all", "all ", "all  ", "knees", "waist"] : ["all", "all ", "knees", "knees ", "waist", "waist "]).trim();
  let { crop, view } = kit.camera(see, wild);
  const kindOfPose = wild ? "poseMove" : pick("rest", ["poseStand", "poseStand ", "poseLow"]).trim();
  const pose = see === "waist" ? pick(`:${kindOfPose}`, visible(GRAMMAR[kindOfPose], see).filter(text => !/<|kick|handstand|cartwheel|running|sprint|crouch|staircase|motorbike|riding|skat/.test(text))) : tell(kindOfPose);

  // Clothes: a ready style, or a set put together from cuts, cloths and things to wear.
  const ready = chance(.3) ? pick("style", glam.ALL_STYLES) : null;
  const worn = dress(ready?.wear ?? { head: [tell("headwear")], outer: [tell("outer")], one: [tell(`one${F}`)], top: [tell(`top${F}`)], bottom: [tell(`bottom${F}`)],
    neck: [tell("neckwear")], waist: [tell("waistwear")], thigh: [tell("thighwear")], legs: GRAMMAR.legwear, feet: GRAMMAR.footwear, hand: [tell("handwear")] },
  { sex, see, trim: () => tell("trim") });

  // No looking up a skirt.
  const skirt = worn.core.some(item => /skirt|dress|gown|qipao|robe|shorts|playsuit|sarong|hot pants/.test(item.text));
  while (skirt && /low angle|ground-level|worm|upside-down/.test(view)) ({ view } = kit.camera(see, wild));

  const role = ready && pick("role", ready.roles);
  const hands = role && (!wild || role.moving) && chance(.7) ? role.action
    : tell(pick("hands-kind", wild ? ["arms", "arms ", "gesture"] : ["arms", "holding", "gesture", "gesture "]).trim());

  let place, near, far, light = tell("light");
  const where = pick("where", ["spot", "spot ", "spot  ", "backdrop", "backdrop ", "world", "splash"]).trim();
  if (where === "spot") place = tell("spot");
  else if (where === "backdrop") place = tell("backdrop");
  else {
    const scene = where === "splash" ? pick("splash", glam.SPLASH) : pick("place", pick("world", WORLDS).places.filter(p => !p.air));
    [place, near, far] = [scene.at, pick("do", visible(scene.do, see)), scene.bg[0] && pick("bg", scene.bg)];
  }

  const hair = tell(`hair${F}`);
  const parts = [
    { line: 1, text: `${sex === "f" ? "1girl" : "1boy"}${kind ? `, ${kind}${noun}` : ""}` },
    { line: 1, text: `${tell("skin")} skin`, about: "body", w: .5 },
    { line: 1, text: hair },
    { line: 1, text: crown, about: "motif", w: 2 },
    { line: 2, text: tell("gaze"), about: "face", w: 2 },
    { line: 2, text: tell("eyes"), about: "face", w: 1.8 },
    { line: 2, text: kit.soft(tell("soft")), about: "face", w: 1.6 },
    { line: 2, text: tell(`face${F}`), about: "face", w: .9 },
    { line: 2, text: tell(`face${F}`), about: "face", w: .4 },
    { line: 3, text: kind ? `${tell("size")} ${tell(`shape${F}`)}` : `${tell("size")} ${noun}, ${tell(`shape${F}`)}` },
    { line: 3, text: tail, about: "body", w: 2 },
    { line: 3, text: tell("mark"), about: "body", w: .7 },
    { line: 4, text: crop, about: "camera", w: 2 },
    { line: 4, text: view, about: "camera", w: 3 },
    { line: 4, text: pose },
    { line: 4, text: hands, about: "hands", w: 2 },
    { line: 4, text: wild && tell("motion"), about: "motion", w: 1.8 },
    { line: 4, text: near, about: "place", w: .7 },
    { line: 4, text: tell("powerWay"), about: "power", w: .8 },
    { line: 4, text: tell("friend"), about: "friend", w: .35 },
    ...[...worn.core.map(item => ({ ...item, line: 4 })), ...worn.extra.map(item => ({ ...item, line: 4, about: "clothes", w: .8 }))].sort((a, b) => a.order - b.order),
    ...kit.bareParts(worn, see).map(text => ({ line: 4, text, about: "bare", w: .6 })),
    { line: 4, text: place, about: "place", w: 3 },
    { line: 4, text: far, about: "place", w: .6 },
    { line: 4, text: light, about: "light", w: 1.4 },
    { line: 4, text: tell("effect"), about: "effect", w: .9 },
    { line: 4, text: tell("effect"), about: "effect", w: .3 },
    { line: 4, text: `${kit.palette.id === "black" || kit.palette.id === "white" ? "%a" : "%a and %b"} colour scheme`, about: "light", w: .12 },
  ];
  return { parts, plan: { mode: "glamour", being: odd, sex, world: where, style: ready?.id ?? "own", place, pose, view, wild, dressed: worn.dressed } };
}
