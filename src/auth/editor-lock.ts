// Inert UI alone does not stop background saves or global shortcuts.
let locked = false;
let generation = 0;

export const isEditorLocked = () => locked;
export const editorGeneration = () => generation;

export function setEditorLocked(value: boolean) {
  if (value && !locked) generation += 1;
  locked = value;
}
