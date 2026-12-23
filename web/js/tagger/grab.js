// Gets the file of a picture that is shown from another site. The page itself may read it only where the site allows;
// otherwise ComfyUI fetches it (ideas/__init__.py).
async function read(address) {
  try {
    const response = await fetch(address, { credentials: "same-origin", referrerPolicy: "no-referrer" });
    const blob = await response.blob();
    return response.ok && blob.type.startsWith("image/") ? blob : null;
  } catch { return null; }
}

export async function grab(addresses) {
  for (const address of addresses) {
    const found = await read(address)
      ?? (address.startsWith("https://") ? await read(`api/ideas/image?url=${encodeURIComponent(address)}`) : null);
    if (found) return found;
  }
  return null;
}
