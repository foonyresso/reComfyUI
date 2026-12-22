// Colours, finishing touches, framing, light and effects.
import { list } from "../pick.js";

// [id: the hue that leads, then sets of three colours: main / second / accent]
export const PALETTES = Object.entries({
  red: "crimson, bone white, brass; oxblood, dusty pink, black; vermilion, navy, cream",
  orange: "burnt orange, teal, ivory; tangerine, plum, silver; rust, sky blue, charcoal",
  yellow: "mustard, slate blue, white; lemon yellow, black, coral; saffron, deep violet, copper",
  green: "bottle green, rose, gold; sage, terracotta, off-white; acid green, dark grey, lilac",
  teal: "teal, apricot, dark brown; turquoise, scarlet, sand; petrol blue, peach, pewter",
  blue: "cobalt blue, orange, chalk white; pale blue, chocolate, red; navy, butter yellow, mint",
  purple: "aubergine, lime, antique gold; lavender, moss green, black; violet, amber, pearl grey",
  pink: "dusty rose, forest green, cream; hot pink, cobalt blue, white; salmon, indigo, bronze",
  brown: "chocolate, turquoise, beige; caramel, burgundy, pale blue; umber, mint, copper",
  black: "black, neon yellow, silver; black, blood red, ivory; charcoal, electric blue, white",
  white: "white, scarlet, gold; ivory, sage, dark brown; chalk white, ultramarine, black",
  grey: "ash grey, coral, midnight blue; silver, emerald, black; dove grey, marigold, wine red",
}).map(([id, sets]) => ({ id, sets: list(sets).map(set => set.split(",").map(c => c.trim())) }));

export const DETAILS = list("with frayed hems; with dense floral embroidery; with contrast piping; patched at the elbows; with oversized buttons; with a checkerboard pattern; with tiny mirrors sewn on; with hand-painted waves; with wide vertical stripes; with quilted seams; with burnt edges; with geometric appliqué; with long fringe; with a faded print; with polka dots; with visible white stitching; with metal studs; with scalloped edges; with a paisley pattern; splashed with paint; with zigzag trim; with pleated panels; dusted with snow-like lint; with moon and star motifs; with one loose button; with dip-dyed ends");

// see: how much of the body is in the picture. Things that are not in it are not described.
export const FRAMES = [
  ...list("full body; full body from a low angle; full body from high above; wide shot with a distant figure in a huge space; full body in side view; full body from a tilted camera; full body seen through a doorway; full body with strong foreshortening; full body seen from slightly behind; extreme wide-angle view from the ground; symmetrical centred full body; full body framed by out-of-focus foreground objects").map(id => ({ id, see: "all" })),
  ...list("shot from the knees up; three-quarter shot from a low angle; three-quarter shot off-centre to the left; three-quarter shot from slightly above").map(id => ({ id, see: "knees" })),
  ...list("waist-up portrait; upper body in close three-quarter view; upper body from a low angle; upper body placed at the edge of the frame").map(id => ({ id, see: "waist" })),
];

export const LIGHT = {
  day: list("hard midday sun with short crisp shadows; cool overcast light without shadows; bright morning light from the left; dappled sunlight through moving shade; hazy white daylight; sun breaking through storm clouds in thick beams; clear light after rain with wet reflections; high-key daylight with washed-out highlights; pale winter light; sun flare from behind the figure"),
  dusk: list("low golden light with very long shadows; burning red sunset behind the figure; purple dusk with the last orange rim on the horizon; pink dawn light and thin mist; copper backlight with dark foreground; cold blue twilight with one warm lamp; green-tinged sky before a storm"),
  night: list("full moon backlight with silver edges; deep blue night with warm pools of lamplight; starry sky with faint cold light; flickering firelight from below; sudden lightning flash freezing the scene; northern lights washing everything in green; fireworks lighting one side in red; dim starlight with one bright lantern"),
  in: list("single shaft of light from a high window; candlelight with deep brown shadows; soft window light from one side; warm lamp glow against a dark room; coloured light through patterned glass; dramatic spotlight from above; two-tone magenta and cyan light; dusty sunbeams through shutters; low red light with strong contrast; reflected ripples of light on the ceiling"),
  neon: list("flat greenish fluorescent light; magenta and cyan neon reflections; flickering sign light in acid green; blue screen glow on one side; headlights cutting through haze from behind; orange sodium light with black shadows; pink neon rim light"),
  sea: list("shafts of sunlight from the surface; deep blue gloom with bioluminescent glow; rippling caustic light over everything; dim green light through drifting plankton; one hard lamp beam in black water; silver light from above with a dark abyss below"),
  space: list("harsh white sunlight with pitch-black shadows; soft blue light reflected from a planet; red glow of a dying star; pulsing instrument light from below; violet nebula light; thin crescent of sunrise along a planet's edge"),
  studio: list("diffused soft white light; hard single flash with a sharp black shadow; split red and blue studio light; large softbox from above; strong rim light on a dark figure; warm gradient light from below; even shadowless light; slatted blind shadows across the figure"),
};

export const EFFECTS = list("floating dust motes; soft film grain; shallow depth of field; slow drifting embers; motion blur on the moving parts; faint chromatic aberration; glowing particles; heavy atmospheric haze; long-exposure light trails; soaring confetti; tiny water droplets frozen in the air; anamorphic lens flare; swirling ink-like smoke; soft bloom around the highlights; scattered prism rainbows; falling petals; crackling small sparks; double-exposure silhouette; drifting ash; bokeh circles; radial speed lines; thin ground fog; shimmering heat haze; sparkling frost crystals; soap bubbles catching the light");
// Effects that need air around them.
export const DRY_EFFECTS = /dust|embers|haze|confetti|droplets|smoke|petals|sparks|ash|fog|frost|soap/;

export const COMPANIONS = {
  air: list("one-eyed raven hopping nearby; fat striped cat asleep right beside; three white moths circling the head; small fox watching from a few steps away; goose pulling at the nearest loose thing; paper birds flying past; lizard sunning itself close by; swarm of fireflies tracing a loop around the figure; tame hedgehog sniffing the ground nearby; small round drone hovering at head height; black goat chewing on something stolen; parade of snails crossing in front; owl landing with open wings; floating paper lantern following behind; long-legged spider lowering itself on a thread; two magpies fighting over a button; old greyhound leaning against the figure; ferret peeking out from behind; tiny walking teapot carrying steam; pigeons bursting into flight all around"),
  sea: list("curious seal circling the figure; shoal of silver fish parting around the body; tiny seahorse holding on nearby; large ray gliding overhead; small octopus stealing something shiny; glowing jellyfish drifting past; hermit crab marching by in a teacup; old turtle passing slowly; moray eel peeking out from a gap"),
  space: list("small round drone hovering at head height; loose tools drifting past; cloud of glowing spores following the figure; tiny repair robot clinging nearby; cat in a glass-domed suit floating beside; floating drops of coffee; shoal of paper-thin alien rays gliding by"),
  studio: list("one-eyed raven standing on the floor nearby; white cat walking out of the frame; single red balloon floating beside; three moths circling the head; small tame crocodile lying at one side; floating silk scarf twisting in the air; ring of floating pebbles around the body; pale greyhound sitting upright beside"),
};

// Plain backgrounds, now and then, in place of the world's own places.
export const STUDIO = [
  { at: "simple %a studio backdrop with soft geometric shadows", do: "own shadow stretching up the wall; loose fabric lifted by an unseen fan" },
  { at: "flat %b background with one huge %c circle behind the figure", do: "circle edge lining up with the head like a halo; long shadow crossing the circle" },
  { at: "torn paper collage background in %a and %b", do: "scraps of paper sticking to the figure; paper strips falling past" },
  { at: "endless white room with %a paint spilled across the floor", do: "%a footprints leading up to the figure; paint dripping upward around the body" },
  { at: "dark backdrop with hanging %c threads", do: "threads tangled around the arms; threads pulled tight from every side" },
  { at: "wall of stacked mirrors on a %b background", do: "reflections showing the figure from other angles; broken mirror pieces scattered in front" },
  { at: "minimalist %a background with floating cubes", do: "cubes orbiting slowly around the figure; one cube cracked open nearby" },
  { at: "background of thick visible brushstrokes in %a and %c", do: "brushstrokes bending around the figure; wet colour running down past the shoulders" },
  { at: "halftone dot background fading from %a to %b", do: "bold drop shadow offset to one side; dots scattering where the figure touches them" },
  { at: "%b velvet curtain backdrop", do: "one curtain edge pulled aside; heavy folds pooling around the figure" },
].map(scene => ({ ...scene, id: scene.at, l: "studio", sit: "on a plain white cube; on a tall wooden stool; on a tipped-over chair", lean: "against a tall blank panel; against a stepladder", lie: "on a low round platform; on the bare floor", do: list(scene.do), bg: [""] }));
