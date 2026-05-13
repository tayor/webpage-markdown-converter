import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/shared/defaults";
import { computeMetrics, convertToMarkdown, sanitizeFilenamePattern, sanitizeMarkdownHtml } from "../src/shared/markdown";
import type { ExtractedContent } from "../src/shared/types";

const baseContent: ExtractedContent = {
  title: "The Art of Focus",
  description: "Practical strategies for deep work.",
  author: "Jane Doe",
  publishedDate: "2026-05-13",
  siteName: "Example",
  sourceUrl: "https://example.com/focus?utm_source=mail",
  canonicalUrl: "https://example.com/focus",
  text: "",
  html: `
    <article>
      <nav>Navigation</nav>
      <h1>The Art of Focus</h1>
      <p>Deep work creates meaningful results.</p>
      <p><a href="https://example.com/ref?utm_source=mail&keep=1">Useful link</a></p>
      <img src="https://example.com/fog.jpg" alt="Mountain fog" width="640" height="320">
      <pre><code class="language-ts">const focus = true;</code></pre>
      <table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>
    </article>
  `
};

describe("convertToMarkdown", () => {
  it("preserves structure and strips clutter/tracking parameters", () => {
    const markdown = convertToMarkdown(baseContent, DEFAULT_SETTINGS);
    expect(markdown).toContain("# The Art of Focus");
    expect(markdown).toContain("**By Jane Doe");
    expect(markdown).toContain("[Useful link](https://example.com/ref?keep=1)");
    expect(markdown).toContain("![Mountain fog](https://example.com/fog.jpg)");
    expect(markdown).toContain("```ts");
    expect(markdown).toContain("| A | B |");
    expect(markdown).not.toContain("Navigation");
    expect(markdown).not.toContain("utm_source");
  });

  it("respects disabled links and images", () => {
    const markdown = convertToMarkdown(baseContent, { ...DEFAULT_SETTINGS, keepLinks: false, includeImages: false });
    expect(markdown).toContain("Useful link");
    expect(markdown).not.toContain("[Useful link]");
    expect(markdown).not.toContain("![Mountain fog]");
  });

  it("computes useful document metrics", () => {
    const metrics = computeMetrics(convertToMarkdown(baseContent, DEFAULT_SETTINGS));
    expect(metrics.words).toBeGreaterThan(8);
    expect(metrics.headings).toBeGreaterThanOrEqual(1);
    expect(metrics.images).toBe(1);
    expect(metrics.readingTime).toMatch(/min$/);
  });
});

describe("filename and preview safety", () => {
  it("sanitizes filename tokens for download", () => {
    const filename = sanitizeFilenamePattern("{{title}} - {{domain}} - {{date}}.md", {
      title: "Bad/File:Name?",
      url: "https://www.example.com/posts/1",
      date: new Date("2026-05-13T00:00:00Z")
    });
    expect(filename).toBe("Bad-File-Name - example.com - 2026-05-13.md");
  });

  it("escapes raw html and only renders safe markdown links/images", () => {
    const html = sanitizeMarkdownHtml("# Title\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n[ok](https://example.com)");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain('href="https://example.com"');
  });
});
