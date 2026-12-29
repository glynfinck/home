/**
 * A page's MDX as the words a visitor reads, for the chat to read instead.
 *
 * What the page doesn't show has to go: a comment left in the source
 * (`{/* … *\/}`) is no more public than a draft. Tags go too, but for the
 * words they draw (a caption, a milestone's date). Links and images keep
 * their text and lose their address, so the chat has none to repeat.
 */
export function plainText(mdx: string): string {
  // Code fences split off first: what looks like a tag or a comment in one is
  // code the page shows. Odd pieces are the fences.
  return mdx
    .split(/^(```[\s\S]*?^```[^\n]*$)/m)
    .map((piece, i) => (i % 2 ? piece.replace(/^```[^\n]*\n?/gm, "") : prose(piece)))
    .join("")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** An attribute's value holds quotes or braces, so `>` inside one doesn't end the tag. */
const TAG = /<\/?[A-Za-z](?:[^>"'{]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*>/g;

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)'|\\{"([^"]*)"\\})`))?.slice(1).find(Boolean) ?? "";

function prose(source: string): string {
  return source
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    // A comment that never closes hides the rest of the page.
    .replace(/(\{\s*\/\*|<!--)[\s\S]*$/, "")
    .replace(/^(?:import|export)\s.*$/gm, "")
    .replace(TAG, (tag) => {
      const words = [attr(tag, "when"), attr(tag, "title"), attr(tag, "caption") || attr(tag, "alt")];
      return words.filter(Boolean).map((w) => `${w}. `).join("");
    })
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/(?<![\w*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\w*])/g, "$1");
}
