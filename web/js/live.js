// Live refresh: watches the files in web/. A style change is swapped in place, anything else reloads the page.
let known = null;

async function look() {
  try {
    const files = await (await fetch("api/files")).json();
    const changed = known ? Object.keys({ ...known, ...files }).filter(name => known[name] !== files[name]) : [];
    known = files;
    if (changed.some(name => !name.endsWith(".css"))) return location.reload();
    if (changed.length) {
      for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
        const fresh = link.cloneNode();
        fresh.href = `${link.getAttribute("href").split("?")[0]}?${Date.now()}`;
        fresh.onload = () => link.remove(); // keep the old style until the new one is ready
        link.after(fresh);
      }
    }
  } catch { /* ComfyUI is restarting */ }
  // The friend's program (guest/) looks rarely: every look goes over the internet.
  setTimeout(look, "guest" in document.documentElement.dataset ? 30000 : document.hidden ? 5000 : 700);
}
look();
