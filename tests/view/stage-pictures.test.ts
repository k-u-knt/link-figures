import { readFileSync } from "node:fs";
import { Window } from "happy-dom";

/**
 * A theme may have its own way with the images in a view: Things 3 shows a magnifier over them, and zooms one to fill
 * the window while it is pressed (`position: fixed`, which on the stage, inside the viewport's transform, made the
 * picture vanish while a panel or a card was pressed or dragged by it). On the stage a picture is part of a node: the
 * pointer goes through it to what it is in, so no such rule (`:hover`, `:active`, a cursor) applies to it.
 */
describe("styles.css: a picture on the stage", () => {
  const CSS = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
  const THEME = "body:not(.is-mobile) .view-content img { cursor: zoom-in; }\nbody:not(.is-mobile) .view-content img:active { cursor: zoom-out; }";
  const CURSOR_OF_ITS_LINK = /(\.lf-stage \.lf-live-links a img \{\s*cursor: )inherit( !important;)/;
  // happy-dom leaves a declared `inherit` out of the cascade (the theme's cursor would show through it), so the rule's
  // cursor is read as a marker: what is checked is where the rule applies, and that it wins over the theme's.
  const MARKER = "help";

  /** A figure's stage (a file panel, a note panel and a note card whose links are live) and a note beside it, in one view each. */
  function style(selector: string): { pointerEvents: string; cursor: string } {
    const window = new Window();
    const document = window.document;
    const sheet = document.createElement("style");
    sheet.textContent = `${CSS.replace(CURSOR_OF_ITS_LINK, `$1${MARKER}$2`)}\n${THEME}`;
    document.head.appendChild(sheet);
    document.body.innerHTML =
      '<div class="view-content"><div class="lf-view"><div class="lf-main"><div class="lf-stage"><div class="lf-page"><div class="lf-page-nodes">' +
      '<div class="lf-node" id="panel"><div class="lf-node-body"><div class="lf-image"><img></div></div></div>' +
      '<div class="lf-node" id="note"><div class="lf-node-body"><div class="lf-content markdown-rendered">' +
      '<p><span class="internal-embed image-embed"><img></span> <a class="external-link" href="https://example.org"><img></a></p>' +
      "</div></div></div>" +
      '<div class="lf-node lf-card is-note" id="card"><div class="lf-card-body"><div class="lf-card-content lf-card-embed lf-live-links"><div class="markdown-preview-view markdown-rendered">' +
      '<p><span class="internal-embed image-embed"><img></span> <a class="external-link" href="https://example.org"><span class="internal-embed image-embed"><img></span></a></p>' +
      "</div></div></div></div>" +
      "</div></div></div></div></div></div>" +
      '<div class="view-content" id="reading"><div class="markdown-preview-view"><p><span class="internal-embed image-embed"><img></span></p></div></div>';
    const computed = window.getComputedStyle(document.querySelector(selector) as never);
    return { pointerEvents: computed.pointerEvents, cursor: computed.cursor };
  }

  test("is not a target of the pointer: a file panel's, and one in a note shown in a panel or in a card", () => {
    for (const picture of ["#panel img", "#note p > .image-embed", "#note p > .image-embed img", "#card p > .image-embed", "#card p > .image-embed img"]) {
      expect(style(picture).pointerEvents, picture).toBe("none");
    }
  });

  test("in a link that is not live (a panel's) it is not a target either", () => expect(style("#note a img").pointerEvents).toBe("none"));

  test("in a live link (a card's) it is the link's: it takes the pointer, with the link's cursor", () => {
    expect(style("#card a .image-embed").pointerEvents).toBe("auto");
    expect(style("#card a img").pointerEvents).toBe("auto");
    expect(CSS).toMatch(CURSOR_OF_ITS_LINK);
    expect(style("#card a img").cursor).toBe(MARKER);
  });

  test("off the stage, an image in a note is the theme's", () => {
    expect(style("#reading img").pointerEvents).not.toBe("none");
    expect(style("#reading img").cursor).toBe("zoom-in");
  });
});
