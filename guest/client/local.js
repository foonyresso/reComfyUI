// What this program answers itself, in the shape of the extension's own Python side (saving/, reveal/, ideas/).
// Everything else returns undefined and goes to the owner's computer.
const { dialog, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const { Folders, KINDS } = require("./folders.js");
const { search, picture } = require("./ideas.js");

const json = (value, status = 200) => Response.json(value, { status });
const nothing = status => new Response(null, { status });
const TYPES = { ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };

exports.local = ({ ask, fetchOutside, home }) => {
  const folders = new Folders(home);
  const kept = new Map(); // job id: the promise of its pictures being saved

  async function remote(file) {
    const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder ?? "", type: "temp" });
    const response = await ask(`/view?${query}`);
    if (!response.ok) throw new Error(response.status);
    return Buffer.from(await response.arrayBuffer());
  }

  // A finished picture is written here as soon as the page hears of it, before the page shows it.
  async function keep(images) {
    for (const image of images) {
      for (let attempt = 0; ; attempt++) {
        try {
          folders.write(image.kind, image.filename, await remote(image));
          break;
        } catch (error) {
          if (attempt === 2) { console.error("Not saved:", image.filename, error); break; }
        }
      }
    }
  }
  const imagesOf = entry => Object.values(entry.outputs).flatMap(output => output.images).filter(image => image.kind);

  async function history(id, response) {
    if (!response.ok) return response;
    const answer = await response.json();
    const entry = answer[id];
    if (entry?.recomfy_keep) {
      if (!kept.has(id)) kept.set(id, { images: imagesOf(entry), done: keep(imagesOf(entry)) });
      await kept.get(id).done;
    }
    return json(answer);
  }

  async function saveFile({ file, kind, ask: title }) {
    if (!KINDS.includes(kind) || !file?.filename) return nothing(404);
    const here = folders.find(file);
    if (!title && here) return json({ folder: folders.of(kind), already: true });
    const data = here ? fs.readFileSync(here) : await remote(file);
    try {
      if (!title) {
        folders.write(kind, file.filename, data);
        return json({ folder: folders.of(kind), already: false });
      }
      fs.mkdirSync(folders.of(kind), { recursive: true });
      const { canceled, filePath } = await dialog.showSaveDialog({ title, defaultPath: path.join(folders.of(kind), path.basename(file.filename)) });
      if (canceled) return json({ cancelled: true });
      fs.writeFileSync(filePath, data);
      return json({ folder: path.dirname(filePath) });
    } catch (error) { return json({ error: error.message }, 500); }
  }

  async function chooseFolder({ kind, choose, folder = "" }) {
    if (!KINDS.includes(kind)) return nothing(400);
    if (choose) {
      fs.mkdirSync(folders.of(kind), { recursive: true });
      const { canceled, filePaths } = await dialog.showOpenDialog({ title: choose, defaultPath: folders.of(kind), properties: ["openDirectory", "createDirectory"] });
      if (canceled) return json(folders.all());
      folder = filePaths[0];
    }
    return folders.choose(kind, folder) ? json(folders.all()) : nothing(400);
  }

  return async ({ method, path: address, query, body, type, pass }) => {
    const own = address.replace(/^\/recomfy\/api\//, "");
    const sent = () => JSON.parse(Buffer.from(body).toString());
    switch (`${method} ${own}`) {
      // The page's own memory (localStorage) is kept by this program already.
      case "GET state": return json({ saved: 0, values: {} });
      case "POST state": return json({ ok: true });
      case "GET save/folder": return json(folders.all());
      case "POST save/folder": return chooseFolder(sent());
      case "POST save/file": return saveFile(sent());
      case "POST reveal": {
        const here = folders.find(sent());
        if (here) shell.showItemInFolder(here);
        return here ? json({ ok: true }) : nothing(404);
      }
      case "GET ideas": return search(fetchOutside, query.get("url"));
      case "GET ideas/image": return picture(fetchOutside, query.get("url"));
      case "GET /view": {
        const here = folders.find(Object.fromEntries(query));
        return here && new Response(fs.readFileSync(here), { headers: { "Content-Type": TYPES[path.extname(here)], "Cache-Control": "no-store" } });
      }
      case "POST time": { // the owner's side has written the time into its file: this one is taken again
        const response = await pass();
        const job = response.ok && kept.get(sent().id);
        if (job) await keep(job.images);
        return response;
      }
      case "POST /upload/image": { // a finished X/Y/Z plot also stays here
        const response = await pass();
        const form = await new Response(body, { headers: { "Content-Type": type } }).formData();
        if (response.ok && form.get("type") === "output")
          folders.write("txt2img", form.get("image").name, Buffer.from(await form.get("image").arrayBuffer()));
        return response;
      }
    }
    const job = method === "GET" && address.match(/^\/history\/([\w-]+)$/);
    if (job) return history(job[1], await pass());
  };
};
