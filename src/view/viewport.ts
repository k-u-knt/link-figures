import { pageOriginsPx, pageSizePx, rectContainsPt, type PlacePoint, type Pt, type Rect } from "../model/geometry";
import type { Document, NodeId, Page, PageId } from "../model/types";

export interface Size {
  width: number;
  height: number;
}

/**
 * The pan/zoom transform between world (canvas) coordinates and stage pixels:
 * `screen = world * zoom + (tx, ty)`. Pure maths, so it can be tested without a DOM.
 */
export class Viewport {
  tx = 0;
  ty = 0;
  zoom = 1;
  readonly minZoom = 0.05;
  readonly maxZoom = 8;

  toScreen(p: Pt): Pt {
    return { x: p.x * this.zoom + this.tx, y: p.y * this.zoom + this.ty };
  }

  toWorld(p: Pt): Pt {
    return { x: (p.x - this.tx) / this.zoom, y: (p.y - this.ty) / this.zoom };
  }

  /** Multiplies the zoom by `factor` (clamped), keeping the world point under `screen` where it is. */
  zoomAt(screen: Pt, factor: number): void {
    if (!(factor > 0)) return;
    const next = this.clamp(this.zoom * factor);
    if (next === this.zoom) return;
    const world = this.toWorld(screen);
    this.zoom = next;
    this.tx = screen.x - world.x * next;
    this.ty = screen.y - world.y * next;
  }

  panBy(dx: number, dy: number): void {
    this.tx += dx;
    this.ty += dy;
  }

  /** Zooms so `r` fills the stage less `paddingPx` on every side (clamped), with `r` centred. */
  fitRect(r: Rect, stage: Size, paddingPx = 40): void {
    if (r.width <= 0 || r.height <= 0 || stage.width <= 0 || stage.height <= 0) return;
    const zoom = Math.min((stage.width - 2 * paddingPx) / r.width, (stage.height - 2 * paddingPx) / r.height);
    this.centreOn({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, stage, zoom);
  }

  /** Puts the world point at the middle of the stage, at `zoom` (clamped) when given and at the current zoom otherwise. */
  centreOn(world: Pt, stage: Size, zoom: number = this.zoom): void {
    if (!Number.isFinite(zoom)) return;
    this.zoom = this.clamp(zoom);
    this.tx = stage.width / 2 - world.x * this.zoom;
    this.ty = stage.height / 2 - world.y * this.zoom;
  }

  cssTransform(): string {
    return `translate(${this.tx}px, ${this.ty}px) scale(${this.zoom})`;
  }

  private clamp(zoom: number): number {
    return Math.min(this.maxZoom, Math.max(this.minZoom, zoom));
  }
}

/**
 * Up to two pointers dragging the canvas, in stage pixels: one pans the viewport by what it moves; two pan it by what
 * their midpoint moves and zoom it about that midpoint by how their distance changes (a pinch). A third pointer is not
 * taken. The mouse's pan (the middle button, or the space bar and the left) is the one-pointer case.
 */
export class PanZoomGesture {
  private readonly pointers = new Map<number, Pt>();

  get size(): number {
    return this.pointers.size;
  }

  has(pointerId: number): boolean {
    return this.pointers.has(pointerId);
  }

  /** Tracks the pointer from `at`; false when two others are tracked already. A tracked pointer is taken to be at `at`. */
  down(pointerId: number, at: Pt): boolean {
    if (!this.pointers.has(pointerId) && this.pointers.size >= 2) return false;
    this.pointers.set(pointerId, { x: at.x, y: at.y });
    return true;
  }

  /** The tracked pointer is now at `at`: `viewport` is panned, and with two pointers zoomed. False for a pointer that is not tracked. */
  move(pointerId: number, at: Pt, viewport: Viewport): boolean {
    if (!this.pointers.has(pointerId)) return false;
    const before = this.shape();
    this.pointers.set(pointerId, { x: at.x, y: at.y });
    const after = this.shape();
    viewport.panBy(after.middle.x - before.middle.x, after.middle.y - before.middle.y);
    if (before.spread > 0 && after.spread > 0) viewport.zoomAt(after.middle, after.spread / before.spread);
    return true;
  }

  /** Lets go of the pointer; false when it was not tracked. */
  up(pointerId: number): boolean {
    return this.pointers.delete(pointerId);
  }

  clear(): void {
    this.pointers.clear();
  }

  /** The midpoint of the tracked pointers, and the distance between two of them (0 for one). */
  private shape(): { middle: Pt; spread: number } {
    const [a, b] = [...this.pointers.values()];
    if (!b) return { middle: a, spread: 0 };
    return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(b.x - a.x, b.y - a.y) };
  }
}

/** The page's rectangle in world coordinates. */
export function pageWorldRect(doc: Document, page: Page): Rect {
  const origin = pageOriginsPx(doc).get(page.id) ?? { x: 0, y: 0 };
  return { ...origin, ...pageSizePx(page) };
}

/** The page under a world point, and the point in that page's pixels; null when it is over the canvas between or around the pages. */
export function pagePointAt(doc: Document, world: Pt): PlacePoint | null {
  for (const page of doc.pages) {
    const rect = pageWorldRect(doc, page);
    if (rectContainsPt(rect, world)) return { page, x: world.x - rect.x, y: world.y - rect.y };
  }
  return null;
}

/**
 * The page whose paper is nearest `world` (no distance when it is on the paper), and the point in that page's pixels,
 * which may lie outside its paper; the first page on a tie, and null for a document without pages.
 */
export function nearestPaperPoint(doc: Document, world: Pt): PlacePoint | null {
  let best: PlacePoint | null = null;
  let bestDistance = Infinity;
  for (const page of doc.pages) {
    const r = pageWorldRect(doc, page);
    const distance = Math.hypot(Math.max(0, r.x - world.x, world.x - (r.x + r.width)), Math.max(0, r.y - world.y, world.y - (r.y + r.height)));
    if (distance < bestDistance) {
      best = { page, x: world.x - r.x, y: world.y - r.y };
      bestDistance = distance;
    }
  }
  return best;
}

/** The page whose centre is nearest `world`; the first page on a tie, and undefined for a document without pages. */
export function nearestPage(doc: Document, world: Pt): Page | undefined {
  let best: Page | undefined;
  let bestDistance = Infinity;
  for (const page of doc.pages) {
    const r = pageWorldRect(doc, page);
    const distance = Math.hypot(r.x + r.width / 2 - world.x, r.y + r.height / 2 - world.y);
    if (distance < bestDistance) {
      best = page;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The page that page-level commands and the inspector act on: the page of the first selected node that is in the
 * document (a selection is never spread over pages), else `nearest`, the page the stage is centred on.
 */
export function pageInFocus(doc: Document, selection: readonly NodeId[], nearest: Page | undefined): Page | undefined {
  for (const id of selection) {
    const node = doc.nodes.find((n) => n.id === id);
    const page = node && doc.pages.find((p) => p.id === node.page);
    if (page) return page;
  }
  return nearest;
}

/** The page `by` places after `current` in `pages` (before it, for a negative `by`), kept within them; `current` when it is not one of them. */
export function pageStep(pages: readonly Page[], current: Page, by: number): Page {
  const at = pages.findIndex((p) => p.id === current.id);
  return at < 0 ? current : pages[Math.min(pages.length - 1, Math.max(0, at + by))];
}

/**
 * The page a page-level command acts on before the selection is asked: the page a right-click focused (`pinned`) while it
 * is still one of `pages`, else `nearest`, the page the stage is centred on.
 */
export function focusPageOf(pinned: PageId | null, pages: readonly Page[], nearest: Page): Page {
  return (pinned === null ? undefined : pages.find((p) => p.id === pinned)) ?? nearest;
}
