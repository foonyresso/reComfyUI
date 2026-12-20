// node tests/xyz.mjs: the X/Y/Z plot's value lists, axes and plan (web/js/scripts/xyz/, the parts that need no page).
import assert from "node:assert/strict";
import { parseValues, splitList, joinList } from "../web/js/scripts/xyz/values.js";
import { AXES, axisById, reorder } from "../web/js/scripts/xyz/axes.js";
import { makePlan, labels, cellSettings } from "../web/js/scripts/xyz/plan.js";

const ints = text => parseValues(text, "int");
assert.deepEqual(splitList('a, "b, c", "say ""hi""",  d '), ["a", "b, c", 'say "hi"', "d"]);
assert.equal(joinList(["a", "b, c", 'q"']), 'a, "b, c", "q"""');
assert.deepEqual(ints("20, 30").values, [20, 30]);
assert.deepEqual(ints("1-5").values, [1, 2, 3, 4, 5]);
assert.deepEqual(ints("1-10 (+3)").values, [1, 4, 7, 10]);
assert.deepEqual(ints("10-4 (-2)").values, [10, 8, 6, 4]);
assert.deepEqual(ints("10-4 (+2)").values, [10, 8, 6, 4]); // a step against the direction still goes the right way
assert.deepEqual(ints("5-1").values, [5, 4, 3, 2, 1]);
assert.deepEqual(ints("0-100 [5]").values, [0, 25, 50, 75, 100]);
assert.deepEqual(ints("-3--1").values, [-3, -2, -1]);
assert.deepEqual(ints("1-3, 10, 20-22").values, [1, 2, 3, 10, 20, 21, 22]);
assert.equal(ints("1.5").error, "whole");
assert.equal(ints("abc").error, "number");
assert.equal(ints("1-5 (0)").error, "step");
assert.equal(ints("1-100000").error, "many");
assert.deepEqual(parseValues("4-8 (+1)", "float").values, [4, 5, 6, 7, 8]);
assert.deepEqual(parseValues("0.1-0.5 (+0.1)", "float").values, [0.1, 0.2, 0.3, 0.4, 0.5]);
assert.deepEqual(parseValues("1-2 [3]", "float").values, [1, 1.5, 2]);
assert.deepEqual(parseValues("5, 6.5", "float").values, [5, 6.5]);
assert.deepEqual(parseValues("red, blue", "text").values, ["red", "blue"]);
assert.equal(parseValues("a, b, c", "order").values.length, 6);
assert.equal(parseValues("a, b, c, d, e, f, g", "order").error, "tokens");

assert.equal(reorder("a girl, red hair, blue eyes, smile", ["blue eyes", "red hair"]), "a girl, blue eyes, red hair, smile");
assert.equal(reorder("x cat y dog z", ["dog", "cat"]), "x dog y cat z");

// Prompt S/R changes the prompt and the negative prompt, and the first value itself changes nothing.
const base = { prompt: "a cat on a mat", own: { negative: "cat, dog", seed: 10 } };
const replace = { axis: "replace", values: ["cat", "dog", "fox"] };
const plan = makePlan([{ axis: "steps", values: [10, 20] }, replace, { axis: "cfg", values: [5, 6, 7] }]);
assert.equal(plan.count, 2 * 3 * 3);
assert.deepEqual(plan.size, [2, 3, 3]);
const cell = cellSettings(base, plan, { x: 1, y: 2, z: 0 }, {});
assert.equal(cell.prompt, "a fox on a mat");
assert.equal(cell.own.negative, "fox, dog");
assert.equal(cell.own.steps, 20);
assert.equal(cell.own.cfg, 5);
assert.equal(base.own.negative, "cat, dog"); // the original is untouched
assert.deepEqual(labels(plan, a => a.name)[0], ["Кроки: 10", "Кроки: 20"]);

// A seed that varies along X and Z: x + z * (nx * ny)
const vary = cellSettings(base, plan, { x: 1, y: 0, z: 2 }, { vary: [true, false, true] });
assert.equal(vary.own.seed, 10 + 1 + 2 * 6);
// ... but never on the Seed axis itself
const seedPlan = makePlan([{ axis: "seed", values: [5, 6] }, null, null]);
assert.equal(cellSettings(base, seedPlan, { x: 1, y: 0, z: 0 }, { vary: [true, true, true] }).own.seed, 6);
assert.equal(typeof cellSettings(base, makePlan([{ axis: "seed", values: [-1] }, null, null]), { x: 0, y: 0, z: 0 }, {}).own.seed, "number");
assert.equal(cellSettings(base, plan, { x: 0, y: 0, z: 0 }, { keepRandom: true }).own.seed === 10, false);

// The model axis is the outer loop, so that each file loads once.
const order = makePlan([{ axis: "steps", values: [1, 2] }, { axis: "model", values: ["a", "b"] }, null]).cells;
assert.deepEqual(order.map(c => c.y), [0, 0, 1, 1]);
// Every axis has a name, a type and an apply function.
for (const axis of AXES) assert.ok(axis.name && axis.type && axis.apply && axisById(axis.id) === axis, axis.id);
console.log("xyz: ok");
