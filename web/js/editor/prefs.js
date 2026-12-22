// The settings of the tools, kept between visits: brush size, hardness, opacity, colour, text font.
export const defaults = { size: 40, hardness: 0.8, opacity: 1, color: "#ffffff", font: "sans-serif", fontSize: 64, bold: false, tolerance: 32, contiguous: true, aligned: true };
export const prefs = { ...defaults, ...JSON.parse(localStorage.recomfyEditorTools ?? "{}") };
export const savePrefs = () => { localStorage.recomfyEditorTools = JSON.stringify(prefs); };
