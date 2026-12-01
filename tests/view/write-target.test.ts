import { callTarget, renameTarget } from "../../src/view/write-target";

const view = (held = false) => ({ held });

describe("callTarget: the view an API call edits", () => {
  test("the open view, where figures are edited", () => {
    const open = view();
    expect(callTarget(open, false)).toBe(open);
    expect(callTarget(null, false)).toBeNull();
  });

  test("none where figures are only looked at: the call goes to the file, and the view follows the file", () => {
    expect(callTarget(view(), true)).toBeNull();
    expect(callTarget(null, true)).toBeNull();
  });
});

describe("renameTarget: where a rename followed into a figure's card links is written", () => {
  test("the open views, where figures are edited", () => {
    const views = [view(), view()];
    expect(renameTarget(views, false)).toBe(views);
  });

  test("the file (null) when the figure is not open", () => {
    expect(renameTarget([], false)).toBeNull();
    expect(renameTarget([], true)).toBeNull();
  });

  test("the file (null) where figures are only looked at, though the figure is open", () => {
    expect(renameTarget([view()], true)).toBeNull();
  });

  test("nowhere (held) when a view holds the figure over damage, view-only or not", () => {
    expect(renameTarget([view(), view(true)], false)).toBe("held");
    expect(renameTarget([view(true)], true)).toBe("held");
  });
});
