// Writes the chosen parts down in the user's structure: one line for each group, in sentences.
//   1 look (body, hair, eyes, face)   2 clothes   3 accessories   4 pose, what the hands and legs do, gaze
//   5 camera   6 place   7 light and effects   8 the closing line
// A group without parts has no line. Each kind of sentence has several wordings, drawn with the same memory as the parts.
import { list } from "./pick.js";

// [S] she  [P] her  [O] her as an object  [is] [has] [wears] in the right number, [x] the parts.
const WORDS = {
  f: { S: "she", P: "her", O: "her", is: "is", has: "has", wears: "wears" }, m: { S: "he", P: "his", O: "him", is: "is", has: "has", wears: "wears" },
  x: { S: "they", P: "their", O: "them", is: "are", has: "have", wears: "wear" }, "": { S: "it", P: "its", O: "it", is: "is", has: "has", wears: "wears" },
};
const SAY = Object.fromEntries(Object.entries({
  has: "[S] [has] [x]; [x] can be seen on [O]; you notice [x]; [S] also [has] [x]",
  role: "[S] [is] [x]; by trade [S] [is] [x]",
  clothes: "[S] [wears] [x]; [S] [is] dressed in [x]; the outfit is [x]; the clothes are [x]; [P] outfit is built on [x]; [S] [has] on [x]",
  bare: "the outfit leaves [x] open to view; the cut shows [x]",
  things: "[S] also [wears] [x]; the accessories include [x]; the look is finished with [x]; the outfit comes with [x]; small details include [x]",
  gaze: "[S] [has] [x]; [P] head and eyes give [x]; the face meets us with [x]",
  camera: "the picture is [x]; it is framed as [x]; the camera takes [x]; this is [x]; the view is [x]",
  place: "the setting is [x]; behind [O] is [x]; the background is [x]; around [O] is [x]; the scene opens onto [x]",
  friend: "[S] [is] accompanied by [x]; there is also [x]; [S] [is] not alone, there is [x]",
  light: "the scene is lit by [x]; the lighting is [x]; the light comes as [x]; the picture is shaped by [x]",
  effect: "the picture is full of [x]; the atmosphere is made of [x]; the air is full of [x]; everything is covered with [x]",
  power: "the air is alive with [x]; the scene is charged with [x]; the main effect is [x]",
  scheme: "the whole picture keeps to [x]; everything is held in [x]",
}).map(([name, text]) => [name, list(text)]));

const HEAD_ENDS = / (with|on|at|worn|over|under|across|in|of|made|hanging|draped|slipping|pushed|tied|open|down|falling|parted|from|like|to|for|between|around|behind|beside|above|along|through|overhead|dripping|floating|running|frozen|moving|spilling|gathered|clinging|standing|pressed|resting|stretched|reaching|crossed|raised|lit|full|covered|overgrown|during|after|before|flooded|carved|shaped|wound|whipped|slung) .*/;
const MASS = /\b(hair|skin|\w*light|rain|snow|wax|paint|golden hour|feet|teeth|armour|glow|smoke|contrast|fur|lipstick|stubble|makeup|eyeliner|eyeshadow|dust|water|art)$|^(closed|chin|gaze|gold dust|sun|light|dark|daylight)\b/;
const GERUND = /^(\w+ing|mid-\S+|perched|slumped|sprawled|coiled|curled|propped|stretched|folded|wound|draped|crouched)\b/;
export function a(text) {
  const bare = text.replace(/[()]|:0\.\d/g, "");
  if (/^(an?|the|one|two|three|both|another|dozens|several|many|rows|layers|half) /.test(bare) || /^[a-z]+[^su']s( |$)/.test(bare) && !/^(canvas|across) /.test(bare)) return text;
  const head = bare.split(", ")[0].replace(HEAD_ENDS, "");
  return MASS.test(head) || /[^s]s$/.test(head) && !/canvas$/.test(head) ? text : `a ${text}`;
}
// A part with a comma inside goes last, so that the list stays readable.
const and = items => {
  const sorted = [...items.filter(item => !item.includes(",")), ...items.filter(item => item.includes(","))];
  return sorted.length < 2 ? sorted.join("") : `${sorted.slice(0, -1).join(", ")} and ${sorted.at(-1)}`;
};
// "holding a lantern" stays as it is, "arms crossed" needs a "with".
const clause = text => GERUND.test(text) ? text : `with ${a(text)}`;
const isPose = pose => GERUND.test(pose) && !/ (kick|twist)$/.test(pose) ? pose : `caught in ${a(pose)}`;
const LOOKS = /^(looking|meeting|staring|gazing|facing|watching|squinting)\b/;
const SEEN = /^(from|through|seen|framed|reflected|centred|off-centre|pushed|cropped|split|at|looking|facing|in)\b|(view|angle|profile|lens|shot|perspective|composition|turned back)$/;

export function write(parts, { sex, human }, { chance, pick }) {
  const words = WORDS[sex] ?? WORDS[""];
  const of = name => parts.filter(part => part.as === name).map(part => part.text);
  const say = (kind, x, from = SAY[kind]) => x && x.length ? `${pick(`say-${kind}`, from).replace(/\[(\w+)\]/g, (_, key) => key === "x" ? x : words[key])}` : "";
  const line = (...sentences) => sentences.filter(Boolean).map(text => `${text.replace(/^\(?[a-z]/, start => start.toUpperCase())}.`).join(" ");
  const sentence = (kind, items) => items.length ? say(kind, and(items.map(a))) : "";

  // 1. The build is always in the first sentence; what else is there changes.
  const features = [...of("eyes"), ...of("skin"), ...of("extra"), ...of("face")];
  const first = [...of("build"), ...(chance(.7) ? of("hair") : [])];
  const rest = [...(first.length > 1 ? [] : of("hair")), ...features];
  const taken = chance(.35) ? rest.splice(0, 1) : [];
  const split = rest.length > 3 ? Math.ceil(rest.length / 2) : rest.length;
  const [who] = of("who");
  const opening = `${a(who)} with ${and([...first, ...taken].map(a))}`;
  const [low, high] = [rest.slice(0, split), rest.slice(split)];
  const kiss = of("kiss").map(text => `${words.S} ${words.is} ${text}`);
  const look = line(opening, sentence("role", of("role")), sentence("has", low), sentence("has", high), ...kiss);

  // 4. The pose, then what the hands and legs do, the movement and the gaze.
  const [pose] = of("pose");
  const held = of("held");
  // "holding a lantern while leaning back" or "leaning back, holding a lantern".
  const swap = held.length && pose && isPose(pose) === pose && chance(.45);
  const doing = [...(swap ? [] : held), ...of("gesture"), ...of("legs")].map(clause);
  const moving = of("motion").map(text => `with ${text}`);
  const [gaze] = of("gaze");
  const gazeInside = gaze && (LOOKS.test(gaze) || chance(.5));
  const main = [swap ? `${held[0]} while ${pose}` : isPose(pose), ...doing, ...moving, ...(gazeInside ? [LOOKS.test(gaze) ? gaze : `with ${a(gaze)}`] : [])];
  const action = line(pose && (chance(.75) || main.length < 2 ? `${words.S} ${words.is} ${main.join(", ")}`
    : `${main[0]}, ${words.S} ${words.is} seen ${main.slice(1).join(", ")}`), gaze && !gazeInside && say("gaze", a(gaze)));

  // 5. "full body, small in the frame", "from above, dutch angle" -> one sentence.
  const [crop] = of("crop");
  const angles = of("view").flatMap(text => text.split(", ")).map(text => SEEN.test(text) ? text : `with ${a(text)}`);
  const frame = crop && a(crop.replace(/^(full body|upper body|head and shoulders)/, "$1 shot"));
  const camera = line(say("camera", [frame, ...angles.sort((x, y) => x.startsWith("with") - y.startsWith("with"))].filter(Boolean).join(", ")));

  // 6. and 7.
  const [place, ...far] = of("place");
  const scene = line(place && `${say("place", a(place))}${[...far.map(a), ...of("near")].map(text => `, with ${text}`).join("")}`, sentence("friend", of("friend")));
  const light = line(sentence("light", of("light")), say("power", and(of("power"))), say("effect", and(of("effect"))), sentence("scheme", of("scheme")));

  return [
    `${sex === "m" ? "(man, male, male focus:2.0), " : ""}${look}`,
    line(sentence("clothes", of("clothes")), sentence("bare", of("bare"))),
    line(sentence("things", of("things"))),
    action, camera, scene, light,
    line(`${human ? "the skin is glossy and shiny, the" : "the"} colors are vibrant and vivid, with depth of field`),
  ].filter(Boolean).join("\n");
}
