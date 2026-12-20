// node tests/batch.mjs: the prompt file of the batch script.
import assert from "node:assert/strict";
import { parsePrompts } from "../web/js/batch/parse.js";
import { EXAMPLE } from "../web/js/batch/sample.js";

const eq = (text, expected) => assert.deepEqual(parsePrompts(text), expected);

eq("", []);
eq("a cat\nb dog\n\nc bird", [
  { prompt: "a cat b dog", negative: null }, { prompt: "c bird", negative: null }]);
eq("a cat\nb dog\nc bird\n", [
  { prompt: "a cat", negative: null }, { prompt: "b dog", negative: null }, { prompt: "c bird", negative: null }]);
eq("cat\nNegative: blurry", [{ prompt: "cat", negative: "blurry" }]);
eq("Prompt: cat\r\nNEGATIVE PROMPT: blurry, low\r\n\r\n\r\ndog\r\nнегатив: text", [
  { prompt: "cat", negative: "blurry, low" }, { prompt: "dog", negative: "text" }]);
eq("\uFEFF# note\ncat\n# another\nNeg: x", [{ prompt: "cat", negative: "x" }]);
eq("Negative: only a negative", []);
eq(EXAMPLE, [
  { prompt: "a red fox in a snowy forest, golden hour, detailed fur, sharp focus", negative: "blurry, low quality, text" },
  { prompt: "a castle on a cliff above the sea, dramatic clouds, cinematic light", negative: null },
  { prompt: "portrait of an old sailor, oil painting, warm colours", negative: "cartoon, watermark" }]);
console.log("batch: ok");
