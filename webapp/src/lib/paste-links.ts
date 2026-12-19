/**
 * Text copied from a document or a web page carries its links in HTML only:
 * pasted into a plain text box, "le guide de plantation" loses its address.
 * This turns the pasted HTML into text where each link reads
 * `[le guide de plantation](https://…)`, which the help pages show as a link.
 * Returns null when the pasted content holds no web link (paste as usual).
 */
export function pastedLinksAsText(html: string): string | null {
  if (!/<a\s[^>]*href=["']?https?:/i.test(html)) return null;

  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out.push((node.textContent ?? "").replace(/\s+/g, " "));
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName;
    if (tag === "STYLE" || tag === "SCRIPT") return;
    if (tag === "BR") {
      out.push("\n");
      return;
    }
    if (tag === "A") {
      const href = node.getAttribute("href") ?? "";
      const label = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (/^https?:\/\//i.test(href)) {
        // "wiki/Chêne_(arbre)": a raw ")" would end the link early.
        const safe = href.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20");
        out.push(!label || label === href ? safe : `[${label.replace(/[[\]]/g, "")}](${safe})`);
        return;
      }
    }
    const block = /^(P|DIV|LI|H[1-6]|TR|UL|OL)$/.test(tag);
    if (tag === "LI") out.push("- ");
    node.childNodes.forEach(walk);
    if (block) out.push("\n");
  };

  walk(doc.body);
  return out
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/^- {2,}/gm, "- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
