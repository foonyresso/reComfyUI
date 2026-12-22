// The folders for pictures: "pictures" beside the program, or the ones chosen in the Saving tab. Inside, a folder a day.
const fs = require("fs");
const path = require("path");

const KINDS = ["txt2img", "img2img", "inpaint"];
const USUAL = { txt2img: "txt2img", img2img: "img2img", inpaint: "img2img" };
const NAME = /^[\w-]{1,100}\.(png|jpg|webp)$/; // names come from the other computer: nothing else becomes a file here

exports.KINDS = KINDS;
exports.Folders = class {
  constructor(home) {
    this.home = home;
    this.file = path.join(home, "data", "folders.json");
    try { this.chosen = JSON.parse(fs.readFileSync(this.file, "utf8")); } catch { this.chosen = {}; }
  }
  usual(kind) { return path.join(this.home, "pictures", USUAL[kind]); }
  of(kind) { return this.chosen[kind] || this.usual(kind); }
  all() {
    return { folders: Object.fromEntries(KINDS.map(kind => [kind, this.chosen[kind] ?? ""])),
      usual: Object.fromEntries(KINDS.map(kind => [kind, this.usual(kind)])) };
  }
  choose(kind, folder) {
    folder = folder.trim().replace(/^"|"$/g, "");
    if (folder) {
      if (!path.isAbsolute(folder)) return false;
      try { fs.mkdirSync(folder, { recursive: true }); } catch { return false; }
    }
    this.chosen[kind] = folder;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.chosen));
    return true;
  }
  place(kind, name) { // names begin with the date
    const day = name.match(/^\d{4}-\d\d-\d\d/)?.[0] ?? new Date().toLocaleDateString("sv");
    return path.join(this.of(kind), day, name);
  }
  write(kind, name, data) {
    if (!KINDS.includes(kind) || !NAME.test(name)) throw new Error("name");
    const target = this.place(kind, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }
  // The saved copy of a picture the page names, or undefined.
  find({ filename = "", kind = "txt2img" }) {
    if (!KINDS.includes(kind) || !NAME.test(filename)) return undefined;
    const target = this.place(kind, filename);
    return fs.existsSync(target) ? target : undefined;
  }
};
