// A motif gives a character something of its own: it returns in an ornament, a pattern, a weapon, the background.
// "one/many"; a missing second part means the word stays the same or gets an "s".
import { list } from "../pick.js";

export const MOTIFS = list(`koi/koi; chess piece; spider lily/spider lilies; clockwork gear; jellyfish/jellyfish; playing card; crescent moon; poppy/poppies; thunderbolt; scarab;
  origami crane; candle; peacock feather; skull; strawberry/strawberries; compass/compasses; sunflower; snowflake; violin; dragonfly/dragonflies; key; lotus/lotuses; ammonite;
  comet; rose thorn; mushroom; goldfish/goldfish; bell; dice/dice; wisteria/wisteria flowers; serpent; hourglass/hourglasses; pomegranate; swallow; cassette tape; anchor; eye; maple leaf/maple leaves;
  coral branch/coral branches; crown; teacup; raven; cherry/cherries; lighthouse; padlock; magnolia; scorpion; paper lantern; vinyl record; planet; orca; bee; mask; honeycomb; seashell; umbrella;
  sword lily/sword lilies; traffic light; butterfly/butterflies; tiger stripe; radio; icicle; wax seal; blue flame; quill; camellia; shark tooth/shark teeth; puzzle piece; bamboo leaf/bamboo leaves;
  constellation; lemon slice; perfume bottle; ferris wheel; pearl; warning sign; barcode; telescope; dandelion; beetle; carousel horse; ink blot; star; ribbon; cactus flower; circuit board; bat; lily pad;
  domino/dominoes; pinwheel; harp; iris/irises; gemstone; cloud; feather quill; octopus/octopuses; chandelier; lipstick; matchstick; firework; hydrangea; kite; pocket watch/pocket watches`.replace(/\n\s*/g, " "))
  .map(text => { const [one, many] = text.split("/"); return { id: one, one, many: many ?? `${one}s` }; });
