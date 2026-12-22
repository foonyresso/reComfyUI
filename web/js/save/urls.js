// The addresses of finished pictures. ComfyUI serves its own folders at /view; a picture our save node put
// elsewhere (a chosen folder, or img2img beside the output folder) comes as `recomfy_images` with a `place`.
// `kind` (txt2img, img2img or inpaint) rides along in the address, so Save knows which folder the picture belongs to.
export function pictureUrl(file) {
  const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder,
    ...(file.place ? { place: file.place } : { type: file.type }), ...(file.kind && { kind: file.kind }) });
  return `${file.place ? "/recomfy/api/save/view" : "/view"}?${query}`;
}

// The first picture of a finished job in ComfyUI's history.
export const firstPicture = entry => Object.values(entry?.outputs ?? {})
  .flatMap(output => [...output.images ?? [], ...output.recomfy_images ?? []])[0];

// What the server needs to find the file, or null for a picture that is not on the server (dropped in).
export function fileOf(address) {
  const url = new URL(address, location.href);
  return ["/view", "/recomfy/api/save/view"].includes(url.pathname) ? Object.fromEntries(url.searchParams) : null;
}
