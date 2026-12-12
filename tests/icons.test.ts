import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DatabaseIcon, ImageIcon, ListIcon, PlayIcon, XIcon, type Icon } from "@phosphor-icons/react";
import { DashboardIcon } from "../src/components/dashboard/dashboard-icon";
import { closeSvg, imageSvg, menuSvg } from "../src/lib/phosphor-static";

test("non-React surfaces use the same Phosphor icons as the app", () => {
  const svg = (icon: Icon, size: number) => renderToStaticMarkup(createElement(icon, { size, "aria-hidden": "true" }));
  assert.equal(imageSvg, svg(ImageIcon, 24));
  assert.equal(menuSvg, svg(ListIcon, 18));
  assert.equal(closeSvg, svg(XIcon, 12));
});

test("dashboard glyphs keep their role-specific weight and size", () => {
  for (const [name, icon, size, weight] of [["rail-database", DatabaseIcon, 16, "duotone"], ["play", PlayIcon, 14, "regular"]] as const) {
    const actual = renderToStaticMarkup(createElement(DashboardIcon, { name }));
    const expected = renderToStaticMarkup(createElement(icon, { size, weight, "aria-hidden": "true", className: "inline-block shrink-0" }));
    assert.equal(actual, expected);
  }
});
