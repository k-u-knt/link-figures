/**
 * Where a write of a figure goes when views of it are open: into a view, which then saves, or to the file. Where
 * figures are only looked at (`LinkFiguresPlugin.viewOnly`: a phone, a tablet) no view saves, so every write goes to
 * the file, and the views take the change up from it as they do any change of their file.
 */

/** The view an API call edits: `view`, the open one, or none (the call reads and writes the file) where figures are only looked at. */
export function callTarget<V>(view: V | null, viewOnly: boolean): V | null {
  return viewOnly ? null : view;
}

/**
 * Where a rename followed into a figure's card links is written, given the views that have the figure loaded: `"held"`
 * (nowhere) when one of them holds it over damage; null (the file) when none is open or figures are only looked at;
 * else the views themselves.
 */
export function renameTarget<V extends { held: boolean }>(views: V[], viewOnly: boolean): V[] | "held" | null {
  if (views.some((view) => view.held)) return "held";
  return views.length === 0 || viewOnly ? null : views;
}
