import type { ConversionMetrics, ConversionOptions, ExtractedContent, ExtractPageRequest, ExtractPageResult } from "./shared/types";

const globalScope = window as Window & { __webpageMarkdownConverterContentReady?: boolean };

const DEFAULT_OPTIONS: ConversionOptions = {
  preserveHeadings: true,
  keepLinks: true,
  includeImages: true,
  removeClutter: true,
  qualityMode: "standard",
  stripTrackingLinks: true,
  codeBlockHandling: "preserve"
};

if (!globalScope.__webpageMarkdownConverterContentReady) {
  globalScope.__webpageMarkdownConverterContentReady = true;
  chrome.runtime.onMessage.addListener((request: ExtractPageRequest, _sender, sendResponse) => {
    if (request.type !== "EXTRACT_PAGE") return false;
    try {
      const content = extractPage();
      const options: ConversionOptions = { ...DEFAULT_OPTIONS, ...(request.options ?? {}) };
      const markdown = convertToMarkdown(content, options);
      const metrics = computeMetrics(markdown);
      const result: ExtractPageResult = { content, markdown, metrics, options };
      sendResponse({ ok: true, data: result });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : "Unable to extract page." });
    }
    return true;
  });
}

function extractPage(): ExtractedContent {
  const clone = document.cloneNode(true) as Document;
  const title = meta("og:title") || document.title || firstText("h1") || "Untitled";
  const canonicalUrl = link("canonical") || location.href;
  const root = chooseMainContent(clone);
  cleanup(root);
  absolutize(root);

  return {
    title: clean(title),
    description: clean(meta("description") || meta("og:description")),
    author: clean(meta("author") || meta("article:author") || visibleByline()),
    publishedDate: clean(meta("article:published_time") || timeText()),
    siteName: clean(meta("og:site_name") || location.hostname.replace(/^www\./, "")),
    sourceUrl: location.href,
    canonicalUrl,
    html: root.innerHTML,
    text: clean(root.textContent || "")
  };
}

function chooseMainContent(doc: Document): Element {
  const direct = doc.querySelector("article, main, [role='main']");
  if (direct && wordCount(direct.textContent || "") > 40) return direct;
  const candidates = Array.from(doc.body.querySelectorAll("article, main, section, div"))
    .map((el) => ({ el, score: scoreElement(el) }))
    .sort((a, b) => b.score - a.score);
  return candidates[0]?.el || doc.body;
}

function scoreElement(el: Element): number {
  const text = el.textContent || "";
  const words = wordCount(text);
  const links = Array.from(el.querySelectorAll("a")).reduce((sum, linkEl) => sum + wordCount(linkEl.textContent || ""), 0);
  const headings = el.querySelectorAll("h1,h2,h3").length;
  const media = el.querySelectorAll("img,figure,pre,table").length;
  return words - links * 1.8 + headings * 20 + media * 15;
}

function cleanup(root: Element): void {
  root.querySelectorAll("script, style, noscript, iframe, svg, nav, form, button, input, select, textarea, [hidden], [aria-hidden='true'], .ad, .ads, .advertisement, .cookie, .banner, .modal, .newsletter, .share, .social, .sidebar, .related").forEach((el) => el.remove());
  root.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
    }
  });
}

function absolutize(root: Element): void {
  root.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((el) => {
    el.href = new URL(el.getAttribute("href") || "", location.href).href;
  });
  root.querySelectorAll<HTMLImageElement>("img[src]").forEach((el) => {
    el.src = new URL(el.getAttribute("src") || "", location.href).href;
  });
}

function meta(name: string): string {
  return document.querySelector<HTMLMetaElement>(`meta[name="${name}"], meta[property="${name}"]`)?.content || "";
}

function link(rel: string): string {
  return document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)?.href || "";
}

function firstText(selector: string): string {
  return document.querySelector(selector)?.textContent || "";
}

function visibleByline(): string {
  return firstText("[rel='author'], .author, .byline, [class*='author'], [class*='byline']");
}

function timeText(): string {
  return document.querySelector("time")?.getAttribute("datetime") || document.querySelector("time")?.textContent || "";
}

function clean(value = ""): string {
  return value.replace(/\s+/g, " ").trim();
}

function wordCount(value: string): number {
  return (value.match(/\b[\w'-]+\b/g) || []).length;
}

const BLOCK_TAGS = new Set(["P", "DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE"]);
const TRACKING_PARAMS = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "mc_cid", "mc_eid", "igshid", "ref"]);

function convertToMarkdown(content: ExtractedContent, options: ConversionOptions): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(content.html || `<main>${escapeHtml(content.text)}</main>`, "text/html");
  const root = doc.body;
  if (options.removeClutter) removeMarkdownClutter(root);

  const parts: string[] = [];
  const pageTitle = clean(content.title || doc.querySelector("h1")?.textContent || "Untitled");
  parts.push(`# ${pageTitle.replace(/^#+\s*/, "")}`);
  if (content.description) parts.push(clean(content.description));
  const metadata = formatMetadata(content);
  if (metadata) parts.push(metadata);

  const body = childrenToMarkdown(root, options).trim();
  if (body) parts.push(body);
  return cleanupMarkdown(parts.join("\n\n"), options);
}

function computeMetrics(markdown: string): ConversionMetrics {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/[#>*_`~|[\]()!-]/g, " ");
  const words = (text.trim().match(/\b[\w'-]+\b/g) || []).length;
  const headings = (markdown.match(/^#{1,6}\s+/gm) || []).length;
  const images = (markdown.match(/!\[[^\]]*]\([^)]*\)/g) || []).length;
  return { words, readingTime: `${Math.max(1, Math.ceil(words / 225))} min`, headings, images };
}

function childrenToMarkdown(root: ParentNode, options: ConversionOptions): string {
  return Array.from(root.childNodes).map((node) => nodeToMarkdown(node, options, 0)).filter(Boolean).join("\n\n");
}

function nodeToMarkdown(node: Node, options: ConversionOptions, depth: number): string {
  if (node.nodeType === Node.TEXT_NODE) return clean(node.textContent || "");
  if (!(node instanceof Element)) return "";
  const tag = node.tagName;

  if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "SVG") return "";
  if (tag.match(/^H[1-6]$/)) {
    if (!options.preserveHeadings) return inlineChildren(node, options);
    const level = Number(tag.slice(1));
    return `${"#".repeat(Math.min(6, Math.max(2, level)))} ${inlineChildren(node, options)}`.trim();
  }
  if (tag === "P") return inlineChildren(node, options);
  if (tag === "BR") return "\n";
  if (tag === "A") {
    const text = inlineChildren(node, options) || clean(node.textContent || "");
    const href = node.getAttribute("href");
    if (!options.keepLinks || !href) return text;
    return `[${escapeLinkText(text)}](${cleanUrl(href, options.stripTrackingLinks)})`;
  }
  if (tag === "IMG") {
    if (!options.includeImages) return "";
    const src = node.getAttribute("src") || "";
    if (!src || isDecorativeImage(node)) return "";
    return `![${escapeLinkText(clean(node.getAttribute("alt") || "Image"))}](${cleanUrl(src, options.stripTrackingLinks)})`;
  }
  if (tag === "PRE") {
    const code = node.textContent?.replace(/\n+$/g, "") || "";
    const language = options.codeBlockHandling === "preserve" ? detectLanguage(node) : "";
    return `\`\`\`${language}\n${code}\n\`\`\``;
  }
  if (tag === "CODE") return `\`${clean(node.textContent || "")}\``;
  if (tag === "BLOCKQUOTE") return inlineBlocks(node, options).split("\n").map((line) => `> ${line}`).join("\n");
  if (tag === "UL" || tag === "OL") {
    return Array.from(node.children).map((child, index) => {
      const marker = tag === "OL" ? `${index + 1}.` : "-";
      return `${"  ".repeat(depth)}${marker} ${inlineBlocks(child, options, depth + 1)}`;
    }).join("\n");
  }
  if (tag === "TABLE") return tableToMarkdown(node, options);
  if (tag === "HR") return "---";
  if (BLOCK_TAGS.has(tag)) return inlineBlocks(node, options, depth);
  return inlineChildren(node, options);
}

function inlineChildren(element: Element, options: ConversionOptions): string {
  return Array.from(element.childNodes).map((child) => nodeToMarkdown(child, options, 0)).join("").replace(/[ \t]+\n/g, "\n").replace(/\s+/g, " ").trim();
}

function inlineBlocks(element: Element, options: ConversionOptions, depth = 0): string {
  return Array.from(element.childNodes).map((child) => nodeToMarkdown(child, options, depth)).filter(Boolean).join("\n\n").trim();
}

function tableToMarkdown(table: Element, options: ConversionOptions): string {
  const rows = Array.from(table.querySelectorAll("tr")).map((row) =>
    Array.from(row.querySelectorAll("th,td")).map((cell) => inlineChildren(cell, options).replace(/\|/g, "\\|"))
  ).filter((row) => row.length);
  if (!rows.length) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const normalized = rows.map((row) => [...row, ...Array(width - row.length).fill("")]);
  return [normalized[0], Array(width).fill("---"), ...normalized.slice(1)].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

function removeMarkdownClutter(root: ParentNode): void {
  root.querySelectorAll("nav, aside, form, iframe, script, style, noscript, .ad, .ads, .advertisement, .cookie, .banner, .modal, .newsletter, [role='navigation'], [aria-hidden='true']").forEach((el) => el.remove());
}

function cleanupMarkdown(markdown: string, options: ConversionOptions): string {
  let output = markdown.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  if (options.qualityMode === "clean") {
    const seen = new Set<string>();
    output = output.split(/\n{2,}/).filter((block) => {
      const key = block.toLowerCase().replace(/\W+/g, " ").trim();
      if (key.length < 30) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).join("\n\n");
  }
  return `${output}\n`;
}

function formatMetadata(content: ExtractedContent): string {
  const bits = [];
  if (content.author) bits.push(`By ${content.author}`);
  if (content.publishedDate) bits.push(content.publishedDate);
  return bits.length ? `**${bits.join(" · ")}**` : "";
}

function cleanUrl(value: string, stripTracking: boolean): string {
  try {
    const url = new URL(value, location.href);
    if (stripTracking) {
      for (const param of Array.from(url.searchParams.keys())) {
        if (TRACKING_PARAMS.has(param.toLowerCase())) url.searchParams.delete(param);
      }
    }
    return url.href;
  } catch {
    return value.replace(/[)\s]/g, encodeURIComponent);
  }
}

function detectLanguage(node: Element): string {
  const match = node.querySelector("code")?.className.match(/language-([a-z0-9-]+)/i) || node.className.match(/language-([a-z0-9-]+)/i);
  return match?.[1] || "";
}

function isDecorativeImage(node: Element): boolean {
  const width = Number(node.getAttribute("width") || 0);
  const height = Number(node.getAttribute("height") || 0);
  const src = node.getAttribute("src") || "";
  return Boolean((width && width < 24) || (height && height < 24) || src.startsWith("data:") || /pixel|spacer|tracking/i.test(src));
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

function escapeLinkText(value: string): string {
  return value.replace(/[[\]]/g, "\\$&");
}
