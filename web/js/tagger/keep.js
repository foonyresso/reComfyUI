// Keeps the picture and the model's answer, so that they survive a reload. IndexedDB, because a picture is too big for localStorage.
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("recomfy-tagger", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("last");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function run(mode, act) {
  try {
    const base = await open();
    return await new Promise((resolve, reject) => {
      const request = act(base.transaction("last", mode).objectStore("last"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).finally(() => base.close());
  } catch { return undefined; /* private mode or a full disk: only the memory of it is lost */ }
}

export const keep = record => run("readwrite", store => store.put(record, "last"));
export const kept = () => run("readonly", store => store.get("last"));
