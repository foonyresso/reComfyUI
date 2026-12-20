// Keeps everything the page remembers (the localStorage keys that start with "recomfy") in ComfyUI's user
// folder too, so it comes back after an app restart, a reboot, another port or another window.
// A classic script in <head>: it must finish before the splash and the modules read localStorage.
// New features need nothing from this file: saving under a "recomfy..." key is enough.
(() => {
  const STAMP = "recomfySavedAt";
  const read = () => Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith("recomfy") && key !== STAMP).sort().map(key => [key, localStorage[key]]));
  let known = "{}"; // what the server has

  try {
    const request = new XMLHttpRequest();
    request.open("GET", "api/state", false); // waits, so that nothing starts with old values
    request.setRequestHeader("X-reComfyUI", "1");
    request.send();
    const { saved, values } = request.status === 200 ? JSON.parse(request.responseText) : {};
    // The newer side wins: this browser is ahead when ComfyUI was gone at the moment of a change.
    if (values && saved > Number(localStorage[STAMP] ?? 0)) {
      for (const key of Object.keys(read())) delete localStorage[key];
      Object.assign(localStorage, values);
      localStorage[STAMP] = saved;
      known = JSON.stringify(read());
    } else if (values) known = JSON.stringify(values);
  } catch { /* the browser's own copy is used */ }

  let last = JSON.stringify(read());
  let sending = false;
  async function save(leaving = false) {
    const now = JSON.stringify(read());
    if (now !== last || !localStorage[STAMP]) {
      last = now;
      localStorage[STAMP] = Date.now();
    }
    if (now === known || (sending && !leaving)) return;
    sending = true;
    try {
      const response = await fetch("api/state", { method: "POST", keepalive: leaving,
        headers: { "X-reComfyUI": "1" }, body: `{"saved":${localStorage[STAMP]},"values":${now}}` });
      if (response.ok) known = now;
    } catch { /* tried again on the next tick */ }
    sending = false;
  }

  setInterval(save, 500);
  addEventListener("pagehide", () => save(true));
})();
