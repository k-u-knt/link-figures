import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { paperInk } from "../../src/view/paper-ink";

test("white paper gets black ink and a grey 60% of the way to the paper", () =>
  expect(paperInk("#ffffff")).toEqual({ ink: "#000000", muted: "#999999" }));

test("black paper gets white ink and a dark grey", () => expect(paperInk("#000000")).toEqual({ ink: "#ffffff", muted: "#666666" }));

test("off-white paper (#f4f4f4) is still light", () => expect(paperInk("#f4f4f4")).toEqual({ ink: "#000000", muted: "#929292" }));

test("mid and dark greys follow the contrast crossover: #999999 gets black ink, #333333 white", () => {
  expect(paperInk("#999999")).toEqual({ ink: "#000000", muted: "#5c5c5c" });
  expect(paperInk("#333333")).toEqual({ ink: "#ffffff", muted: "#858585" });
});

test("a dark colour gets white ink, a pale or mid one black", () => {
  expect(paperInk("#1e1e1e").ink).toBe("#ffffff");
  expect(paperInk("#003366").ink).toBe("#ffffff");
  expect(paperInk("#fdf6e3").ink).toBe("#000000");
  expect(paperInk("#ffee99").ink).toBe("#000000");
  expect(paperInk("#808080").ink).toBe("#000000");
});

test("the switch is at a relative luminance of 0.179, where black and white text have equal contrast", () => {
  // Linear luminance of a grey v/255 is 0.179 at v = 117.4.
  expect(paperInk("#767676").ink).toBe("#000000");
  expect(paperInk("#757575").ink).toBe("#ffffff");
});

test("short, upper-case and alpha forms are read; the alpha is ignored", () => {
  expect(paperInk("#fff")).toEqual(paperInk("#ffffff"));
  expect(paperInk("#FFFFFF")).toEqual(paperInk("#ffffff"));
  expect(paperInk("#000000ff")).toEqual(paperInk("#000"));
  expect(paperInk("#00000000")).toEqual(paperInk("#000"));
});

test("paper that is not a hex colour counts as white", () => {
  for (const bad of ["", "white", "rgb(0,0,0)", "#12", "#ggg", "ffffff"]) expect(paperInk(bad)).toEqual(paperInk("#ffffff"));
});

/**
 * A theme colours some of a note's text for its own background, past the ink the paper sets: Things 3 makes bold text
 * white in dark mode, with `!important`, in a stylesheet that comes after the plugin's; Obsidian builds the colour of a
 * table's header from the theme's text colour on `body`, and a link's from the theme's accent. On white paper those do
 * not show, so there such text is given the colour of the text it is in (`inherit`).
 */
describe("styles.css: text of a note on paper that a theme colours for its own background", () => {
  const CSS = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
  // What a dark theme gives: Things 3's rule for bold text, and Obsidian's rules with the colours their variables have on `body`.
  const THEME = [
    ".theme-dark strong, .theme-dark b, .theme-dark .markdown-preview-view strong { color: #ffffff !important; }",
    ".markdown-rendered th { color: #dadada; }",
    "a, .markdown-rendered .internal-link, .markdown-rendered .internal-link.is-unresolved, .external-link { color: #a68af9; }",
    "a:hover, .markdown-rendered .internal-link:hover { color: #c4b3fb; }",
    "a.tag { color: #f1f1f1; background-color: #2f7155; }",
  ].join("\n");
  const INK_OF_ITS_TEXT = /(\.lf-page \.lf-content\.markdown-rendered :is\([^)]*(?:\)[^)]*)*\) \{\s*color: )inherit( !important;)/;
  // happy-dom leaves a declared `inherit` out of the cascade (the theme's colour would show through it), so the rule's
  // colour is read as a marker: what is checked here is where the rule applies, and that it wins over the theme's.
  const MARKER = "#123456";
  /** The colour of the element at `selector`: a content panel and a card that show one note on a white sheet, in a dark theme, inside a note's reading view as an embedded figure is. */
  function colourOf(selector: string): string {
    const window = new Window();
    const document = window.document;
    const style = document.createElement("style");
    style.textContent = `${CSS.replace(INK_OF_ITS_TEXT, `$1${MARKER}$2`)}\n${THEME}`;
    document.head.appendChild(style);
    document.body.className = "theme-dark";
    document.body.innerHTML =
      '<div class="markdown-preview-view"><div class="lf-page" style="--lf-ink: #000000"><div class="lf-page-nodes">' +
      '<div class="lf-node"><div class="lf-node-body"><div class="lf-content markdown-rendered">' +
      '<p>The <strong>bold</strong> and <b>b</b> part, <a class="internal-link">a note</a>, <a class="internal-link is-unresolved">no note</a>, ' +
      '<a class="external-link" href="https://example.org">a site</a>, <a href="#top">an anchor</a> and <a class="tag" href="#tag">#tag</a></p>' +
      "<table><thead><tr><th>Head</th></tr></thead><tbody><tr><td>cell</td></tr></tbody></table>" +
      "</div></div></div>" +
      '<div class="lf-node lf-card is-note"><div class="lf-card-body"><div class="lf-card-content markdown-rendered"></div></div></div>' +
      "</div></div></div>";
    // The card shows the same note.
    for (const child of Array.from(document.querySelector(".lf-content")!.childNodes)) document.querySelector(".lf-card-content")!.appendChild(child.cloneNode(true));
    return window.getComputedStyle(document.querySelector(selector) as never).color;
  }

  test("it is given the colour of the text it is in", () => expect(CSS).toMatch(INK_OF_ITS_TEXT));

  test("bold text: that wins over the colour the theme gives it", () => {
    expect(colourOf(".lf-content strong")).toBe(MARKER);
    expect(colourOf(".lf-content b")).toBe(MARKER);
    expect(colourOf(".lf-content p")).toBe("#000000");
  });

  test("a table's header", () => {
    expect(colourOf(".lf-content th")).toBe(MARKER);
    expect(colourOf(".lf-content td")).toBe("#000000");
  });

  test("a link, to a note, to a note that is not there, to a site and to an anchor", () => {
    for (const link of [".internal-link:not(.is-unresolved)", ".is-unresolved", ".external-link", 'a[href="#top"]']) expect(colourOf(`.lf-content ${link}`)).toBe(MARKER);
  });

  test("a tag keeps the theme's colour: it is drawn on a background of its own", () => expect(colourOf(".lf-content a.tag")).toBe("#f1f1f1"));

  test("a card is off the paper: its text keeps the theme's colours", () => {
    expect(colourOf(".lf-card strong")).toBe("#ffffff");
    expect(colourOf(".lf-card th")).toBe("#dadada");
    expect(colourOf(".lf-card .internal-link")).toBe("#a68af9");
  });
});
