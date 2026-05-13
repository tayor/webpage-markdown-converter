import { DEFAULT_SETTINGS, TRACKING_PARAMS } from "./defaults";
import type { ConversionMetrics, ConversionOptions, ExtractedContent, UserSettings } from "./types";

const BLOCK_TAGS = new Set(["P", "DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE"]);

export function mergeOptions(settings: UserSettings, options: Partial<ConversionOptions> = {}): ConversionOptions {
  return {
    preserveHeadings: options.preserveHeadings ?? settings.preserveHeadings,
    keepLinks: options.keepLinks ?? settings.keepLinks,
    includeImages: options.includeImages ?? settings.includeImages,
    removeClutter: options.removeClutter ?? settings.removeClutter,
    qualityMode: options.qualityMode ?? settings.defaultMarkdownStyle,
    stripTrackingLinks: options.stripTrackingLinks ?? settings.stripTrackingLinks,
    codeBlockHandling: options.codeBlockHandling ?? settings.codeBlockHandling
  };
}

export function convertToMarkdown(content: ExtractedContent, options: ConversionOptions = DEFAULT_SETTINGS): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(content.html || `<main>${escapeHtml(content.text)}</main>`, "text/html");
  const root = doc.body;
  if (options.removeClutter) removeClutter(root);

  const parts: string[] = [];
  const title = sanitizeText(content.title || doc.querySelector("h1")?.textContent || "Untitled");
  parts.push(`# ${escapeMarkdownText(title)}`);

  if (content.description) parts.push(sanitizeText(content.description));
  const meta = formatMetadata(content);
  if (meta) parts.push(meta);

  const body = childrenToMarkdown(root, options).trim();
  if (body) parts.push(body);

  return cleanupMarkdown(parts.join("\n\n"), options);
}

export function computeMetrics(markdown: string): ConversionMetrics {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/[#>*_`~|[\]()!-]/g, " ");
  const words = (text.trim().match(/\b[\w'-]+\b/g) || []).length;
  const headings = (markdown.match(/^#{1,6}\s+/gm) || []).length;
  const images = (markdown.match(/!\[[^\]]*]\([^)]*\)/g) || []).length;
  const minutes = Math.max(1, Math.ceil(words / 225));
  return { words, readingTime: `${minutes} min`, headings, images };
}

export function sanitizeFilenamePattern(pattern: string, data: { title: string; url?: string; author?: string; date?: Date }): string {
  const date = data.date ?? new Date();
  const domain = data.url ? safeDomain(data.url) : "site";
  const title = data.title || "untitled";
  const slug = slugify(title);
  const formatted = pattern
    .replaceAll("{{title}}", title)
    .replaceAll("{{date}}", date.toISOString().slice(0, 10))
    .replaceAll("{{domain}}", domain)
    .replaceAll("{{slug}}", slug)
    .replaceAll("{{author}}", data.author || "unknown");
  const clean = formatted
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-\s+-/g, " -")
    .replace(/-+/g, "-")
    .trim()
    .slice(0, 140)
    .replace(/[. ]+$/g, "");
  return clean.toLowerCase().endsWith(".md") ? clean : `${clean || "untitled"}.md`;
}

export function sanitizeMarkdownHtml(markdown: string): string {
  const safeMarkdown = markdown.replace(/\[([^\]]+)]\((?!https?:\/\/)[^)]+\)/gi, "$1");
  const escaped = escapeHtml(safeMarkdown);
  return escaped
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h1>$1</h1>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/!\[([^\]]*)]\((https?:\/\/[^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
    .replace(/\[([^\]]+)]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noreferrer noopener" target="_blank">$1</a>')
    .split(/\n{2,}/)
    .map((block) => {
      if (/^<h[1-3]>/.test(block) || /^<img/.test(block)) return block;
      if (/^- /.test(block)) {
        const items = block.split("\n").map((line) => `<li>${line.replace(/^- /, "")}</li>`).join("");
        return `<ul>${items}</ul>`;
      }
      return `<p>${block.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");
}

function childrenToMarkdown(root: ParentNode, options: ConversionOptions): string {
  return Array.from(root.childNodes)
    .map((node) => nodeToMarkdown(node, options, 0))
    .filter(Boolean)
    .join("\n\n");
}

function nodeToMarkdown(node: Node, options: ConversionOptions, depth: number): string {
  if (node.nodeType === Node.TEXT_NODE) return sanitizeText(node.textContent || "");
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
    const text = inlineChildren(node, options) || sanitizeText(node.textContent || "");
    const href = node.getAttribute("href");
    if (!options.keepLinks || !href) return text;
    return `[${escapeLinkText(text)}](${cleanUrl(href, options.stripTrackingLinks)})`;
  }
  if (tag === "IMG") {
    if (!options.includeImages) return "";
    const src = node.getAttribute("src") || "";
    if (!src || isDecorativeImage(node)) return "";
    const alt = node.getAttribute("alt") || "Image";
    return `![${escapeLinkText(sanitizeText(alt))}](${cleanUrl(src, options.stripTrackingLinks)})`;
  }
  if (tag === "PRE") {
    const code = node.textContent?.replace(/\n+$/g, "") || "";
    const language = options.codeBlockHandling === "preserve" ? detectLanguage(node) : "";
    return `\`\`\`${language}\n${code}\n\`\`\``;
  }
  if (tag === "CODE") return `\`${sanitizeText(node.textContent || "")}\``;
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
  return Array.from(element.childNodes)
    .map((child) => nodeToMarkdown(child, options, 0))
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\s+/g, " ")
    .trim();
}

function inlineBlocks(element: Element, options: ConversionOptions, depth = 0): string {
  return Array.from(element.childNodes)
    .map((child) => nodeToMarkdown(child, options, depth))
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

function tableToMarkdown(table: Element, options: ConversionOptions): string {
  const rows = Array.from(table.querySelectorAll("tr")).map((row) =>
    Array.from(row.querySelectorAll("th,td")).map((cell) => inlineChildren(cell, options).replace(/\|/g, "\\|"))
  ).filter((row) => row.length);
  if (!rows.length) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const normalized = rows.map((row) => [...row, ...Array(width - row.length).fill("")]);
  const header = normalized[0];
  const divider = Array(width).fill("---");
  return [header, divider, ...normalized.slice(1)].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

function removeClutter(root: ParentNode): void {
  root.querySelectorAll("nav, aside, form, iframe, script, style, noscript, .ad, .ads, .advertisement, .cookie, .banner, .modal, .newsletter, [role='navigation'], [aria-hidden='true']").forEach((el) => el.remove());
}

function cleanupMarkdown(markdown: string, options: ConversionOptions): string {
  let output = markdown
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (options.qualityMode === "clean") {
    const seen = new Set<string>();
    output = output
      .split(/\n{2,}/)
      .filter((block) => {
        const key = block.toLowerCase().replace(/\W+/g, " ").trim();
        if (key.length < 30) return true;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .join("\n\n");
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
    const url = new URL(value, "https://example.invalid");
    if (stripTracking) {
      for (const param of Array.from(url.searchParams.keys())) {
        if (TRACKING_PARAMS.has(param.toLowerCase())) url.searchParams.delete(param);
      }
    }
    return url.href.replace("https://example.invalid", "");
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

function sanitizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

function escapeMarkdownText(value: string): string {
  return value.replace(/^#+\s*/, "").trim();
}

function escapeLinkText(value: string): string {
  return value.replace(/[[\]]/g, "\\$&");
}

function safeDomain(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "site";
  }
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "untitled";
}
