// i2i as ComfyUI nodes: the source picture is resized (or its missing edges are filled), encoded, and sampled with a denoise.
// Returns the latent that the sampler starts from. `run` is the plan of js/i2i/prepare.js.

export function addSource(graph, run, vae) {
  graph.source = { class_type: "LoadImage", inputs: { image: run.file } };
  if (run.fill) {
    // The edges that the picture does not reach are painted over; the mask is soft, so the picture melts into the new part.
    let image = ["source", 0];
    if (run.inner.width !== run.sourceWidth || run.inner.height !== run.sourceHeight) {
      graph.sourceSize = { class_type: "ImageScale", inputs: { image, upscale_method: "lanczos", ...run.inner, crop: "disabled" } };
      image = ["sourceSize", 0];
    }
    graph.sourcePad = { class_type: "ImagePadForOutpaint", inputs: { image, ...run.pad, feathering: run.feather } };
    graph.sourceLatent = { class_type: "VAEEncodeForInpaint", inputs: { pixels: ["sourcePad", 0], vae, mask: ["sourcePad", 1], grow_mask_by: 6 } };
    return { latent: ["sourceLatent", 0], denoise: 1 };
  }
  graph.sourceSize = { class_type: "ImageScale", inputs: { image: ["source", 0], upscale_method: "lanczos", width: run.width, height: run.height, crop: "disabled" } };
  graph.sourceLatent = { class_type: "VAEEncode", inputs: { pixels: ["sourceSize", 0], vae } };
  if (!run.mask) return { latent: ["sourceLatent", 0], denoise: run.denoise };
  // The selection from the editor: only the white part is redrawn.
  graph.sourceMask = { class_type: "LoadImageMask", inputs: { image: run.mask, channel: "red" } };
  graph.sourceMaskImage = { class_type: "MaskToImage", inputs: { mask: ["sourceMask", 0] } };
  graph.sourceMaskSize = { class_type: "ImageScale", inputs: { image: ["sourceMaskImage", 0], upscale_method: "bilinear", width: run.width, height: run.height, crop: "disabled" } };
  graph.sourceMaskBack = { class_type: "ImageToMask", inputs: { image: ["sourceMaskSize", 0], channel: "red" } };
  graph.sourceNoise = { class_type: "SetLatentNoiseMask", inputs: { samples: ["sourceLatent", 0], mask: ["sourceMaskBack", 0] } };
  return { latent: ["sourceNoise", 0], denoise: run.denoise };
}

// Inpaint: the region that came out of the sampler is shrunk to its old size and put back into the whole picture,
// through the soft mask, so what ComfyUI saves is the whole picture. `run.paste` is made by i2i/prepare.js.
export function addPaste(graph, run, image) {
  const { crop, file } = run.paste;
  graph.pasteFull = { class_type: "LoadImage", inputs: { image: file } };
  graph.pasteSize = { class_type: "ImageScale", inputs: { image, upscale_method: "lanczos", width: crop.w, height: crop.h, crop: "disabled" } };
  graph.pasteComposite = { class_type: "ImageCompositeMasked", inputs: {
    destination: ["pasteFull", 0], source: ["pasteSize", 0], x: crop.x, y: crop.y, resize_source: false, mask: ["sourceMask", 0] } };
  return ["pasteComposite", 0];
}
