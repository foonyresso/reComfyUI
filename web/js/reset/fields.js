// Sets a field as if the user did it, so that whoever listens to it saves and redraws.
export function setField(field, value) {
  if (field.type === "checkbox") field.checked = value;
  else {
    // A name that is switched off in the lists of the settings window is still a valid choice.
    if (field.tagName === "SELECT" && ![...field.options].some(option => option.value === value)) field.append(new Option(value));
    field.value = value;
  }
  for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
}

// The same for the fields with data-key: { steps: "8", … }.
export function setKeys(values) {
  for (const [key, value] of Object.entries(values)) setField(document.querySelector(`[data-key="${key}"]`), value);
}
