import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// The root test run has no tsconfig, so TSX compiles to classic `React.createElement` calls.
(globalThis as { React?: typeof React }).React = React;
import { Prose } from "../src/components/ui/prose/prose";

const render = (body: string) => renderToStaticMarkup(createElement(Prose.Root, { body }));

describe("Prose renders the shared body AST", () => {
  it("renders every block and inline format", () => {
    const html = render("## Two\n\n### Three\n\n1. one\n2. two\n\n- dash\n\n> quoted\n> line\n\n**strong** *em* `code` [link](/shop/kit)\nnext");
    for (const fragment of ["<h2", ">Two</h2>", "<h3", ">Three</h3>", "<ol", "list-decimal", "<li>one</li>", "<ul", "list-disc", "<blockquote", "<p>quoted<br/>line</p>", "<strong", ">strong</strong>", "<em>em</em>", "<code", ">code</code>", 'href="/shop/kit"', "<br/>next"]) {
      assert.ok(html.includes(fragment), `missing ${fragment} in ${html}`);
    }
  });

  it("opens only external links in a new tab, with noopener noreferrer", () => {
    const html = render("[site](/blog/a) [web](https://example.com) [mail](mailto:a@b.co) https://bare.example");
    assert.match(html, /<a href="\/blog\/a" class="[^"]*">site<\/a>/);
    assert.match(html, /<a href="https:\/\/example.com" class="[^"]*" target="_blank" rel="noopener noreferrer">web<\/a>/);
    assert.match(html, /<a href="mailto:a@b.co" class="[^"]*">mail<\/a>/);
    assert.match(html, /<a href="https:\/\/bare.example" class="[^"]*" target="_blank" rel="noopener noreferrer">https:\/\/bare.example<\/a>/);
  });

  it("never emits HTML from the body and renders unsafe links as text", () => {
    const html = render("<script>alert(1)</script> [x](javascript:alert(1)) [y](data:text/html,hi) <img src=x onerror=alert(1)>");
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("<img"));
    assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
    assert.ok(!/href="(javascript|data):/i.test(html));
    assert.ok(html.includes(" x y "));
  });
});
