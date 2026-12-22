// The main direction: striking, alluring characters in the manner of mobile game splash art.
// Limits that hold for every combination: always clothed (a top and a bottom, or one piece), nothing see-through on the
// body, no framing on intimate parts, and a clearly grown body in the build line. No names of games or characters.
// Same marks as in worlds.js, plus f: / m: for things only one sex gets here, and the slot "thigh".
import { list } from "../pick.js";

export const TYPES = [
  ["human", ""], ["human2", ""],
  ["fox", "tall fluffy fox ears", "thick fox tail swaying behind"], ["cat", "black cat ears with a small gold ring", "slender cat tail"],
  ["wolf", "grey wolf ears, one notched", "bushy wolf tail"], ["tiger", "rounded white tiger ears", "striped tail"],
  ["rabbit", "long lop rabbit ears"], ["ram", "curled ram horns with gold caps"], ["deer", "slender branching antlers"],
  ["dragon", "swept-back crystal dragon horns", "scaled dragon tail", "dragon-blooded"], ["demon", "polished black horns", "thin spaded tail", "demon"],
  ["oni", "single red horn on the brow", "", "oni"], ["elf", "long pointed ears with dangling earrings", "", "elf"], ["darkelf", "long pointed ears with silver cuffs", "", "dark elf"],
  ["angel", "broken glowing halo above the head", "pair of white wings folded behind", "fallen angel"], ["raven", "black feathers growing among the hair", "raven wings spread behind", "raven-winged"],
  ["android", "slim glowing antenna pieces beside the ears", "glowing seam lines along the arms", "android"], ["vampire", "", "small bat wings at the lower back", "vampire"],
  ["merblood", "translucent fin-shaped ears", "shimmering scales along the shoulders", "sea-blooded"], ["phoenix", "crest of burning feathers", "tail of long fiery plumes", "phoenix-blooded"],
  ["shark", "fin-like ears", "heavy shark tail", "shark-tailed"], ["celestial", "thin floating ring of light behind the head", "", "celestial"], ["snake", "small jade scales along the temples", "long white snake coiled around the shoulders", "snake-blooded"],
  ["butterfly", "thin curling antennae", "luminous butterfly wings", "butterfly-winged"],
].map(([id, crown, trait = "", kind = ""]) => ({ id: `g-${id}`, crown, trait, kind: kind || (id.startsWith("human") ? "" : `${id}-eared`.replace("ram-eared", "ram-horned").replace("deer-eared", "antlered")) }));

export const SKIN = list("fair skin; warm tan skin; dark brown skin; pale porcelain skin; golden skin; deep ebony skin; light olive skin; bronze skin; cool ivory skin; soft beige skin; ash grey skin; pale blue skin");

export const HAIR = {
  colour: list("crimson; rose pink; silver; platinum blonde; jet black; midnight blue; teal; emerald; lavender; white; honey blonde; copper; black with red inner layer; white fading into pink; blue fading into silver; black with a white streak; violet; ash grey; golden orange; wine red; mint; dark brown with gold tips; half black and half white"),
  f: list("very long hair flowing in the wind; high ponytail reaching the hips; low braided bun with loose side locks; long hime cut with straight bangs; asymmetrical bob with one long side lock; thick side braid over one shoulder; long wavy hair swept over one eye; half-up hair tied with a long ribbon; wolf cut with long feathered ends; loose curls falling down the back; short layered hair with a crossed fringe; long hair with thin braids and metal clasps; elegant updo pierced with long hairpins; long drill curls over the shoulders; ponytail with a shaved side; sleek chin-length cut tucked behind one ear"),
  m: list("messy medium hair falling over one eye; long straight hair loose down the back; high warrior ponytail with a ribbon; slicked-back hair with one loose strand; short layered hair with a windswept fringe; half-tied hair with long side locks; undercut with a long top; shoulder-length wolf cut; low ponytail over one shoulder; spiky hair swept backwards; wavy hair parted in the middle; long braid with metal rings"),
};

export const GAZE = list("alluring look straight at the viewer; confident look down at the viewer; sidelong glance over one shoulder; teasing wink with one eye closed; sultry look from under long lashes; piercing cold stare; playful look with a tilted head; challenging look with a raised chin; calm look past the viewer; inviting smile directed at the viewer; intense look through falling hair; amused look over the rim of tinted glasses; dangerous glint in the eyes; dreamy distant look");
export const EYES = list("glowing red eyes; bright golden eyes; ice blue eyes; emerald eyes with slit pupils; violet eyes with star-shaped highlights; heterochromia with one blue and one amber eye; pink eyes with a light ring; silver eyes; deep teal eyes; orange gradient eyes; magenta eyes with cross-shaped pupils; dark eyes with a red gleam; turquoise eyes with gold flecks; pale lilac eyes");
export const SOFT = list("half-closed eyes; light blush; faint smirk; parted lips; soft smile; raised eyebrow; small fang; hint of fangs; lowered lashes; playful grin; shiny lips; slight pout; confident grin; cool frown");
export const FACE = {
  f: list("glossy red lips; sharp winged eyeliner; long dark lashes; beauty mark under the eye; beauty mark beside the lips; shimmering eyeshadow; dark plum lipstick; red eyeliner at the outer corners; long tassel earrings; thin gold face chain; crescent mark on the forehead; asymmetrical earrings; white lashes and brows; gradient coral lips; small gem under one eye; defined cheekbones"),
  m: list("sharp jawline; thin scar across the cheek; red eyeliner at the outer corners; neat short beard; rimless glasses; single long earring; beauty mark under the eye; strong brow line; light stubble; small tattoo beside the eye; high cheekbones; silver lip ring; scar through one eyebrow; row of ear cuffs; monocle on a chain"),
};
export const BUILD = {
  f: list("tall hourglass figure; tall curvy figure with a narrow waist; long-legged athletic figure; statuesque figure with a full bust; toned muscular figure with strong shoulders; voluptuous full-hipped figure; tall slender figure with long legs; strong broad-shouldered figure; curvy figure with thick toned thighs; graceful long-limbed dancer's figure; tall powerful warrior's figure; full-figured body with soft curves"),
  m: list("tall broad-shouldered build; lean muscular build with a narrow waist; tall long-legged build; powerful heavy-muscled build; athletic swimmer's build; tall slender build with wide shoulders; toned fighter's build; massive chest and strong arms; long-limbed elegant build; sturdy build with thick forearms"),
};
export const TRAIT = {
  f: list("defined abs; long graceful neck; glowing tattoo down one arm; elegant collarbones; mechanical right arm; dragon tattoo across the shoulder; long toned legs; strong shoulders; scar across the waist; golden cracks along one arm; floral tattoo on the thigh; crystal shards on one shoulder"),
  m: list("defined abs; veined forearms; glowing tattoo across the chest; mechanical left arm; dragon tattoo over one shoulder; scarred chest; strong neck; golden cracks along one arm; large elegant hands; old claw scars on the ribs; crystal shards on one shoulder; tattooed throat"),
};

// f/m: only for women / men. "at" needs something to sit or lean on.
export const POSES = {
  stand: list("standing with one hand on the hip; standing in a dynamic contrapposto pose; standing with crossed legs and shoulders turned; standing with one hand brushing back the hair; standing sideways and looking back; standing tall with arms open; standing with one shoulder turned to the viewer; one arm stretched toward the viewer; standing with one hand at the collar; arms crossed with a relaxed lean of the hips; stretching with one arm above the head; touching the lips with one finger"),
  sit: list("sitting %at with crossed legs; lounging %at like on a throne; sitting sideways %at with one knee raised; perched %at with the chin on one hand; reclining %at on one elbow"),
  lean: list("leaning %at with crossed ankles; leaning back %at with one knee bent; leaning one shoulder %at with folded arms"),
  move: list("leaping through the air with hair and fabric trailing; spinning with the outfit flaring out; landing on one knee with one hand on the ground; striding forward like on a catwalk; mid-kick with one leg extended; dashing low toward the viewer; floating weightless with ribbons circling; dancing with a raised arm; sliding sideways in a combat stance; twisting in mid-air above the ground"),
};

export const POWER = list("%a flames coiling around one arm; shards of ice orbiting the body; arcs of violet lightning jumping between the fingers; ribbon of water spiralling around the figure; storm of glowing petals; %b ink swirls forming a dragon behind; golden clockwork rings turning in the air; swarm of glowing butterflies; floating tarot cards; broken glass suspended in the air; phantom blades fanned out behind the back; %c feathers scattering in all directions; holographic panels around the hands; constellation lines connecting around the body; black smoke shaped like wolves; crystal flowers blooming underfoot; musical notes made of light; chains of light wrapped around the forearm; sand spiralling upward; glowing sigil rotating under the feet; %a silk ribbons whipping through the air; sparks bursting from every step; spectral tiger prowling behind; floating magic books with turning pages; giant spectral hand reaching out behind; neon koi swimming through the air");

const STYLES = {
  techwear: {
    roles: "bounty hunter = resting a long rifle on the shoulder; *street courier = spinning a folding knife; demolition expert = tossing a round grenade up and down; hacker = typing on a floating keyboard; *getaway rider = holding a helmet under one arm; mechanic = resting a giant wrench across the shoulders",
    head: "=red-tinted goggles pushed up on the forehead; =large headphones; baseball cap with metal rings; =angular visor; =metal hair clips",
    outer: "cropped bomber jacket slipping off the shoulders; asymmetrical techwear coat; short leather biker jacket; hooded vest with straps~v; oversized jacket worn off one shoulder; high-collar windbreaker",
    top: "f:cropped zip-up tube top~s~m; f:high-neck sleeveless crop top~s~m; fitted ribbed tank top~s; m:tight compression shirt; f:halter crop top with a bold logo~s~m; strapped tactical vest over a fitted top~s; m:open shirt over a chest harness~c",
    one: "zipped biker suit with contrast panels; f:cut-out bodysuit under a buckled skirt~s~k", bottom: "f:frayed denim shorts~k; f:pleated mini skirt with straps~k; cargo trousers with hanging straps; low-slung baggy trousers; fitted leather trousers; f:asymmetrical zip skirt~k",
    neck: "buckled choker; =dog tags on a chain; =wide metal collar", waist: "=two crossed studded belts; =utility belt with canisters; jacket tied around the waist", thigh: "=black thigh strap with a ring; =thigh holster; =double buckled thigh belts", legs: "f:ripped thigh-high stockings; f:one fishnet stocking; f:over-knee socks with stripes", feet: "=chunky combat boots; high platform sneakers; =knee-high buckled boots", hand: "fingerless gloves; =one armoured glove; mesh arm sleeves", back: "=oversized hammer on the back; =hard case covered in stickers",
  },
  eastern: {
    roles: "*sword dancer = drawing a long slender sword; calligrapher mage = swinging a giant ink brush; *spear master = twirling a tasselled spear; tea house assassin = hiding a smile behind an iron fan; *umbrella duellist = balancing an oil-paper umbrella on the shoulder; guqin musician = plucking glowing strings in the air; talisman keeper = holding a paper talisman between two fingers",
    head: "=gold flower hairpins with tassels; =long jade hair stick; =red silk hair ribbon; =filigree crown with hanging beads; =half fox mask tilted to one side",
    outer: "off-shoulder embroidered robe; long split-tail coat with gold trim; gauzy shawl with cloud motifs~v; one-sleeved overcoat; wide-sleeved jacket worn open; short capelet with knot buttons~v",
    top: "f:halter top with knot buttons~s; crossed-collar sleeveless top~s; f:embroidered chest wrap with straps~s~m; m:open-chest silk robe top~c; high-collar vest with a diamond cut-out~s~c; m:sleeveless martial arts vest~s",
    one: "f:high-slit embroidered qipao~s~k; f:backless halter dress with long panels~s~k; m:layered martial robe~l; asymmetrical one-sleeve robe~s~l", bottom: "f:short layered skirt with long side panels~k; wide pleated trousers; f:wrap skirt with a high slit~k; fitted trousers under a split apron; long open-front waist cape over shorts~k",
    neck: "=gold choker with a jade drop; =red tassel necklace; =beaded collar", waist: "wide corset-like sash with a gold knot; =belt with a jade ring and tassels; =waist chain with coins", thigh: "=gold thigh ring; =red cord tied around one thigh", legs: "f:thigh-high stockings with cloud print; f:stockings with gold seams", feet: "=heeled cloth boots; f:=ankle-strap heels with gold tips; =bare feet with anklets; =tall soft boots", hand: "detached flowing sleeves; =gold finger guards; long half-finger gloves", back: "=sword sheath on the back; =lacquered gourd at the hip",
  },
  gothic: {
    roles: "vampire countess's rival = raising a glass of dark red juice; *scythe bearer = swinging a huge curved scythe; grimoire keeper = holding an open glowing book; rose duellist = kissing the hilt of a rapier; cursed violinist = playing a violin of black glass; *chain exorcist = pulling a glowing chain tight",
    head: "=tilted mini top hat with feathers; f:lace headpiece with roses; =black spiked crown; =thin veil over one eye; f:=horned tiara",
    outer: "long velvet coat with a red lining; feather-collared cape~v; bolero jacket with puffed sleeves~v; high-collar mantle~v; tattered tailcoat",
    top: "f:laced corset over an off-shoulder blouse~s; ruffled shirt open at the collar~c; f:sweetheart corset top~s; brocade waistcoat over a loose shirt~c; m:unbuttoned silk shirt~c",
    one: "f:black off-shoulder gown with a high slit~s~k; f:short tiered dress with a laced bodice~s~k; m:fitted black suit with a rose brooch; f:velvet gown with an open back~s~l", bottom: "f:ruffled high-low skirt~k; narrow leather trousers; f:layered mini skirt with chains~k; high-waisted tailored trousers", neck: "lace choker with a gem; =silver cross on a long chain; velvet neck ribbon; ruffled cravat", waist: "=underbust belt with silver chains; wide corset belt", thigh: "f:lace garter; =thin thigh chain", legs: "f:patterned lace thigh-highs; f:opaque black tights; f:striped stockings", feet: "f:=pointed heels with red soles; =tall laced boots; =buckled platform boots", hand: "long lace gloves; =silver claw rings; short leather gloves", back: "=coffin-shaped case on the back; =bouquet of black roses tucked in the belt",
  },
  military: {
    roles: "elite commander = pointing forward with a baton; *sniper = holding a long decorated rifle upright; naval captain = saluting with two fingers; *cavalry officer = raising a gleaming sabre; war medic = snapping on a glove; artillery ace = leaning on an ornate cannon",
    head: "=tilted officer's cap; beret with a gold badge; =feathered shako; =small tactical earpiece",
    outer: "military coat draped over the shoulders~v; short uniform jacket worn open; half cape with gold cords~v; long white officer's coat; fur-trimmed greatcoat hanging off one shoulder",
    top: "f:fitted sleeveless uniform blouse~s; double-breasted vest; f:cropped uniform top with gold buttons~m; tight turtleneck with a shoulder harness; m:half-unbuttoned uniform shirt~c",
    one: "f:belted uniform dress with a short hem~k; m:decorated full dress uniform; f:fitted admiral dress with a side slit~s~k", bottom: "f:high-waisted pencil skirt with a slit~k; white riding trousers; f:pleated short skirt with gold trim~k; dark tailored trousers; f:tailored shorts~k", neck: "narrow tie; =medal on a ribbon choker; =gold chain across the chest", waist: "=wide belt with a sword hanger; =crossed holster belts", thigh: "=thigh strap with ammunition loops; =leather thigh holster", legs: "f:black tights; f:white thigh-high stockings", feet: "=polished thigh-high boots; =knee-high riding boots; =heeled ankle boots", hand: "white gloves; black leather gloves", back: "=folded banner on the back; =ornate sabre at the hip",
  },
  sacred: {
    roles: "*battle priestess = swinging a smoking censer; bell saint = ringing a floating golden bell; relic guard = planting a greatsword in the ground; star prophet = cradling a glowing orb; choir commander = conducting beams of light; *lantern pilgrim = raising a lantern on a long staff",
    head: "white veil with a gold band; =gold halo crown; =laurel of silver leaves; =jewelled circlet",
    outer: "open white mantle with gold embroidery~v; detached cape hanging from gold shoulder plates~v; flowing hooded stole~v; long sleeveless surcoat~v",
    top: "f:halter-neck draped top~s; f:fitted bodice with a high collar and bare shoulders~s; m:draped one-shoulder top~s~c; gold-plated breastpiece over fitted cloth~s",
    one: "f:draped white dress with a high slit~s~k; f:layered temple gown with an open back~s~l; m:open-front priest robe over fitted trousers~c; one-shoulder pleated gown~s~l", bottom: "f:layered skirt open at one side~k; loose pleated trousers; long split waist cloth over shorts~k", neck: "=broad gold collar; =gem pendant on a fine chain", waist: "=gold filigree belt; rope belt with tassels; wide satin sash", thigh: "=gold thigh ring; white ribbon tied around one thigh", legs: "f:white thigh-high stockings", feet: "=gold laced sandals; =white heeled boots; =bare feet with gold anklets", hand: "white elbow-length gloves; =gold arm rings; detached wide sleeves", back: "=giant ornate cross-shaped blade on the back; =floating prayer ribbons",
  },
  stage: {
    roles: "rock singer = shouting into a glowing microphone; *dance leader = snapping the fingers above the head; electric guitarist = striking an electric guitar; DJ = holding one side of the headphones; *illusionist = throwing a spray of cards; fashion model = lowering sunglasses with one finger",
    head: "=star-shaped sunglasses; f:huge satin bow; =tilted jewelled top hat; =headset microphone; f:=sparkling hair pins",
    outer: "sequinned cropped jacket; long tailcoat with glowing trim; feather boa~v; glossy jacket hanging at the elbows; asymmetrical half jacket",
    top: "f:sequin halter top~s~m; f:off-shoulder ruffled top~s; glittering vest~s; m:shirt open to the chest with silver chains~c; f:corset top with star studs~s; m:sleeveless studded top~s",
    one: "f:short glitter dress with an asymmetrical hem~s~k; m:shimmering suit with a deep open collar~c; f:one-shoulder jumpsuit with flared legs~s; f:mermaid-cut stage gown with a slit~s~k", bottom: "f:layered ruffle mini skirt~k; f:high-waisted satin shorts~k; tight leather trousers; trousers with one glittering leg", neck: "ribbon choker; =layered silver chains; loose bow tie", waist: "=chain belt with star charms; wide satin bow at the back", thigh: "f:ribbon garter; =sparkling thigh strap", legs: "f:glittering tights; f:mismatched thigh-highs; f:fishnet tights", feet: "f:=platform heels; =glossy knee-high boots; =lit-up sneakers", hand: "=one long glove and one bare hand; satin gloves; =stack of silver bracelets", back: "=long trailing ribbons at the back; =electric guitar on the back",
  },
  desert: {
    roles: "*blade dancer = crossing two curved blades overhead; treasure thief = tossing a gold coin; sand sorcerer = letting sand run between the fingers; royal envoy = holding a peacock feather fan; *falcon tamer = raising an arm with a falcon",
    head: "=gold forehead chain with a gem; light hood with coins; =gold cobra circlet; thin face veil",
    outer: "flowing hooded cape~v; open sleeveless robe with gold trim~v; long gauze cape fixed to the wrists~v; short embroidered jacket",
    top: "f:jewelled halter top~s~m; f:wrapped off-shoulder top~s~m; m:open embroidered vest~s~c; f:asymmetrical draped top~s; m:cross-chest leather straps over a sleeveless tunic~s",
    one: "f:draped dress with gold shoulder rings~s~k; m:open-collar silk robe~c~l", bottom: "f:low sash skirt with side slits~k; loose harem trousers with gold cuffs; long split skirt over shorts~k; wide silk trousers", neck: "=wide gold collar with turquoise; =layered gold necklaces", waist: "=belt of gold coins; =jewelled hip chain; knotted silk sash", thigh: "=gold thigh band; =thin thigh chain with coins", legs: "", feet: "=gold strap sandals; =bare feet with ankle bells; =pointed soft boots", hand: "=gold cuffs with finger chains; =serpent arm rings; detached silk sleeves", back: "=pair of curved swords at the back",
  },
  mecha: {
    roles: "mech pilot = resting one hand on a robot's giant finger; *orbital duellist = igniting a beam sabre; satellite gunner = aiming a railgun bigger than the body; *jet racer = fastening one glove with the teeth; AI diplomat = holding a rotating hologram",
    head: "=horn-like comms antennas; =half-transparent visor; =floating halo of drones; =sleek ear modules",
    outer: "short pilot jacket worn at the elbows; long coat with glowing seams; armoured shoulder cape~v; =floating mechanical wing panels~v",
    top: "f:high-neck sleeveless pilot top~s; fitted armoured vest~s; f:cropped armoured top~s~m; m:half-zipped pilot suit top~c",
    one: "fitted pilot suit with glowing lines; f:pilot suit with bare shoulders and thigh cut-outs~s; plated combat suit", bottom: "f:armoured mini skirt over shorts~k; plated trousers; f:fitted shorts with hip armour~k; segmented flight trousers", neck: "=glowing collar unit; =metal choker with a light", waist: "=hip thrusters; =belt of energy cells", thigh: "=thigh armour with vents; =glowing thigh band", legs: "f:armoured thigh-highs; f:matte black tights", feet: "=heeled mechanical boots; =heavy magnetic boots; =bladed skates", hand: "=oversized mechanical gauntlets; black sensor gloves", back: "=folded rail cannon on the back; =ring-shaped thruster behind the back",
  },
  maid: {
    roles: "battle maid = spinning a silver tray like a shield; combat butler = pouring tea with a pistol under the arm; *mansion guardian = swinging a giant mop-shaped halberd; poison sommelier = swirling a glowing cocktail; *knife steward = holding silver knives between the fingers",
    head: "f:ruffled headband with metal thorns; =single monocle; f:lace headpiece with a ribbon; =small gear-shaped hair clip",
    outer: "short tailcoat; frilled bolero~v; long butler coat with split tails; detached puffed sleeves~v",
    top: "f:sleeveless ruffled blouse with a corset~s; crisp waistcoat over a rolled-sleeve shirt~a; m:shirt with a loosened tie and shoulder holster~c; f:high-collar blouse with bare shoulders~s",
    one: "f:fitted maid dress with a layered hem~k; f:backless long maid gown~s~l; m:slim butler suit with armoured shoulders", bottom: "f:ruffled skirt with a small apron~k; f:long split skirt with an apron~k; pressed black trousers", neck: "wide bow tie; velvet choker with a bell; =chain on a high collar", waist: "=corset belt with keys; large bow at the back", thigh: "f:lace garter with a hidden knife; =buckled thigh strap", legs: "f:white thigh-high stockings; f:black tights with a side seam", feet: "=laced heeled boots; =polished shoes with steel heels; =strapped platform shoes", hand: "white wrist gloves; =clawed gauntlets; frilled cuffs", back: "=giant pair of scissors on the back; =chainsaw with lace trim on the back",
  },
  hunter: {
    roles: "*monster hunter = resting a gigantic sword on the shoulder; *forest archer = drawing a glowing bow; beast tamer = scratching a huge wolf under the chin; relic raider = holding a torch high; storm witch = lifting a crackling staff; *dual-axe mercenary = spinning two short axes",
    head: "wide witch hat with a bent tip; =leather headband with feathers; hood with fur trim; =small animal skull hair clip",
    outer: "torn travelling cloak~v; fur mantle over one shoulder~v; hooded short cape~v; long leather coat with buckles; open sleeveless coat~v",
    top: "f:laced leather top~s~m; loose shirt open at the collar~c; f:off-shoulder tunic with a leather bodice~s; m:chest harness over a sleeveless shirt~s; scaled armour top~s; f:wrapped crop top with straps~s~m",
    one: "f:short belted hunter dress~s~k; m:armoured travel robe~l; f:witch dress with a high slit~s~k", bottom: "f:leather shorts with a half skirt~k; fitted leather trousers; torn long skirt with a side slit~k; trousers with knee armour", neck: "=fang necklace; long torn scarf; =leather collar with a gem", waist: "=belts with potion bottles; =wide leather corset belt; =belt with animal charms", thigh: "=leather thigh straps; =thigh sheath with a dagger", legs: "f:mismatched thigh-highs; f:torn dark tights", feet: "=thigh-high leather boots; =fur-trimmed boots; =heeled armoured boots", hand: "=one spiked gauntlet; fingerless leather gloves; wrapped forearms", back: "=quiver of glowing arrows on the back; =giant folded crossbow on the back",
  },
  noir: {
    roles: "crime boss = rolling a coin across the knuckles; *casino dealer = shuffling cards in a long arc; double agent = blowing smoke from a silver pistol; jazz diva = leaning into an old microphone; private eye = lifting a hat with one finger; *jewel thief = dangling a diamond necklace",
    head: "fedora tilted over one eye; =wide hat with a feather; =round tinted glasses; f:=diamond hair comb",
    outer: "fur-collared coat hanging off the shoulders; long trench coat worn open; pinstripe jacket draped over the shoulders~v; velvet shawl~v",
    top: "f:satin camisole~s; fitted waistcoat over a rolled-sleeve shirt~a~c; f:off-shoulder satin blouse~s; m:silk shirt unbuttoned at the chest~c; f:halter waistcoat~s",
    one: "f:satin evening gown with a high slit~s~k; m:three-piece suit with a loose tie; f:tight cocktail dress with a cut-out waist~s~m~k; f:wide-leg jumpsuit with an open back~s", bottom: "f:high-slit satin skirt~k; high-waisted tailored trousers; f:tight leather skirt~k; pinstripe trousers", neck: "=pearl choker; loosened silk tie; =gold chain; =long diamond necklace", waist: "=thin gold belt; =holster belt", thigh: "f:lace garter with a playing card; =thigh holster", legs: "f:seamed black stockings; f:fishnet stockings", feet: "f:=stiletto heels; =polished two-tone shoes; f:=ankle-strap heels", hand: "long opera gloves; =gold rings on every finger; leather driving gloves", back: "",
  },
  ocean: {
    roles: "*sky pirate = pointing a flintlock pistol to the side; tide queen = holding a trident; *surf champion = holding a painted surfboard under one arm; siren singer = blowing into a spiral shell; harbour smuggler = biting into a gold coin; storm navigator = holding up a glowing compass",
    head: "=feathered tricorne hat; f:=coral hair comb; =white sunglasses on the head; =straw sun hat with a ribbon; =shell hair ornament",
    outer: "open captain's coat with gold epaulettes; light beach shirt worn open; short sailor cape~v; long wind-blown sash cape~v",
    top: "f:knotted crop top~s~m; ruffled shirt open to the chest~c; f:bandeau top with gold rings~s~m; m:open vest over bare arms~s~c; f:laced corset with rope ties~s",
    one: "f:wrap beach dress~s~k; f:ruffled pirate dress with a high-low hem~s~k; sleeveless diving suit with bright panels~s", bottom: "f:sarong tied at one hip~k; f:high-waisted shorts with rope lacing~k; loose rolled-up trousers; tight breeches with side laces; swim shorts with bold print~k", neck: "=pearl strand; =gold coin necklace; thin neck scarf", waist: "=belt with a brass compass; wide striped sash; =rope belt with shells", thigh: "=strap with a hidden dagger; =pearl thigh chain", legs: "f:net stockings", feet: "=folded-cuff boots; =bare feet with shell anklets; =strapped sandals", hand: "=rope bracelets; half gloves; =gold cuffs", back: "=harpoon gun on the back; =small anchor on a chain on the back",
  },
  royal: {
    roles: "chess queen = lifting a giant chess piece; *royal knight = levelling a jewelled lance; star princess regent = holding a sceptre; mirror sorcerer = touching a floating mirror; crown thief = spinning a crown on one finger; *rose general = sweeping a banner through the air",
    head: "=tall jewelled crown; =floating broken crown; f:=tiara with star points; =gold leaf hair ornament",
    outer: "floor-length royal mantle worn off the shoulders~v; asymmetrical half cape with gold chains~v; embroidered tailcoat; layered petal-like cape~v",
    top: "f:jewelled off-shoulder bodice~s; m:embroidered doublet open at the collar~c; f:gold armoured corset~s; ornate sleeveless waistcoat~s",
    one: "f:ball gown with an open-front skirt~s~k; m:white and gold royal suit; f:armoured dress with thigh-high slit~s~k; f:strapless layered gown~s~l", bottom: "f:open-front overskirt over shorts~k; fitted white trousers; f:petal-shaped mini skirt~k; trousers with gold side stripes", neck: "=diamond collar; =jewelled brooch on a lace jabot; =choker with a large gem", waist: "=ornate gold belt; wide silk sash with a brooch", thigh: "f:=jewelled garter; =gold thigh armour", legs: "f:white thigh-highs with gold trim; f:patterned tights", feet: "f:=crystal heels; =gold-plated heeled boots; =white knee-high boots", hand: "elbow-length satin gloves; =gold gauntlets; =jewelled rings over gloves", back: "=jewelled greatsword on the back; =long train of floating fabric",
  },
};

export const ALL_STYLES = Object.entries(STYLES).map(([id, { roles, ...wear }]) => ({
  id: `s-${id}`,
  roles: list(roles).map(text => {
    const [role, action] = text.replace(/^\*/, "").split(" = ");
    return { id: role, action, moving: text.startsWith("*") };
  }),
  wear: Object.fromEntries(Object.entries(wear).map(([slot, text]) => [slot, list(text)])),
}));

// Splash art backgrounds, about as often as the places of the worlds.
export const SPLASH = [
  { at: "abstract %a splash background with sweeping gold lines", do: "gold lines wrapping around the figure" },
  { at: "deep starry night backdrop with %a nebula clouds", do: "star dust gathering around the figure" },
  { at: "white background with bold %a geometric shapes and thin diagonal stripes", do: "shapes breaking apart behind the figure" },
  { at: "%a ink wash background with huge brushstrokes", do: "ink splashes following every movement" },
  { at: "giant glowing magic circle in %c on a dark background", do: "circle light shining up through the clothes edges" },
  { at: "stained glass wall in %a and %b", do: "coloured light patches sliding over the figure" },
  { at: "shattering mirror background with %a reflections", do: "mirror shards flying toward the viewer" },
  { at: "huge full moon in front of a %a sky", do: "moonlit clouds rolling around the feet" },
  { at: "sea of %a flowers under a dark sky", do: "petals lifted into the air around the figure" },
  { at: "black and %c graffiti wall with bold paint strokes", do: "wet paint spray hanging in the air around" },
  { at: "throne room dissolving into %b particles", do: "marble pieces floating upward around the figure" },
  { at: "mechanical hangar with a giant robot in the shadows", do: "warning lights sweeping over the figure" },
  { at: "city skyline at night with giant %a screens", do: "neon reflections sliding across the outfit" },
  { at: "translucent crystal pillars in %b and white", do: "crystals growing toward the figure" },
  { at: "waterfall of light and floating %c lanterns", do: "lanterns drifting past the shoulders" },
  { at: "layered paper-cut clouds in %a and %c", do: "cloud layers curling around the figure" },
].map(scene => ({ ...scene, id: scene.at, l: "splash", sit: "on a floating throne; on a broken pillar; on a huge weapon stuck in the ground; on a stack of cases", lean: "against a giant sword; against a tall column", do: list(scene.do), bg: [""] }));

export const LIGHT = list("polished rim light in two colours; dramatic backlight with a glowing outline; soft key light with sparkling highlights; cinematic side light with deep shadows; warm golden glow from behind; cool moonlit rim light; bright high-contrast light with crisp highlights; coloured light from the glowing effects; glossy light with soft bloom; low light with a strong %c accent");
