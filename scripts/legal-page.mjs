// Writes the Privacy Policy (docs/legal/PRIVACY-POLICY.md) as one plain HTML page for the public site, so that it has an address of
// its own that needs no script, no account and no app: https://rookie2401.github.io/go-v0/privacy/ . The apps show the same text
// from the same file (packages/goreview/app/legal.ts, packages/golearn-extension/app/legal.ts), so the three cannot differ.
//
//   node scripts/legal-page.mjs <output folder>      writes <output folder>/index.html
//
// The Markdown it reads is the small subset the policy is written in: headings, paragraphs, lists, block quotes, a rule, bold,
// italic, code and http(s) links. Everything else is text, and all text is escaped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const POLICY_SOURCE = path.join(ROOT, 'docs', 'legal', 'PRIVACY-POLICY.md');
export const APP_ADDRESS = 'https://rookie2401.github.io/go-v0/app/';

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text) {
  let out = '';
  let last = 0;
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    out += escape(text.slice(last, m.index));
    if (m[1] !== undefined) out += `<strong>${escape(m[1])}</strong>`;
    else if (m[2] !== undefined) out += `<em>${escape(m[2])}</em>`;
    else if (m[3] !== undefined) out += `<code>${escape(m[3])}</code>`;
    else if (/^https?:\/\//i.test(m[5])) out += `<a href="${escape(m[5])}">${escape(m[4])}</a>`;
    else out += escape(m[4]);
    last = m.index + m[0].length;
  }
  return out + escape(text.slice(last));
}

/** The body of the page: the Markdown as HTML. */
export function markdownToHtml(src) {
  const out = [];
  let para = [];
  let list = [];
  let quote = [];
  const flush = () => {
    if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
    if (list.length) { out.push(`<ul>\n${list.map((i) => `<li>${inline(i)}</li>`).join('\n')}\n</ul>`); list = []; }
    if (quote.length) { out.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`); quote = []; }
  };
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (heading) { flush(); out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`); }
    else if (/^-{3,}$/.test(line)) { flush(); out.push('<hr>'); }
    else if (/^[-*]\s+/.test(line)) { if (para.length || quote.length) flush(); list.push(line.replace(/^[-*]\s+/, '')); }
    else if (/^>\s?/.test(line)) { if (para.length || list.length) flush(); quote.push(line.replace(/^>\s?/, '')); }
    else if (list.length) list[list.length - 1] += ' ' + line.trim();
    else para.push(line.trim());
  }
  flush();
  return out.join('\n');
}

/** The whole page. No script, no picture, nothing fetched from anywhere. */
export function renderLegalPage(markdown, title = 'Privacy Policy') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · GoLearn</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; font: 17px/1.6 Georgia, 'Times New Roman', serif; color: #1f1c18; background: #faf7f1; }
main { max-width: 44rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
h1 { font-size: 2rem; line-height: 1.2; margin: 0 0 1rem; }
h2 { font-size: 1.3rem; line-height: 1.3; margin: 2.2rem 0 .6rem; }
p, ul { margin: 0 0 1rem; }
ul { padding-left: 1.3rem; }
li { margin: 0 0 .5rem; }
a { color: #6b4a16; }
code { font: .9em ui-monospace, Consolas, monospace; overflow-wrap: anywhere; }
nav { font: 15px/1.4 system-ui, sans-serif; margin: 0 0 2rem; }
@media (prefers-color-scheme: dark) { body { color: #f1e8d7; background: #1c1915; } a { color: #d9b77a; } }
</style>
</head>
<body>
<main>
<nav><a href="${APP_ADDRESS}">GoLearn</a></nav>
${markdownToHtml(markdown)}
</main>
</body>
</html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outDir = process.argv[2];
  if (!outDir) { console.error('usage: node scripts/legal-page.mjs <output folder>'); process.exit(2); }
  const markdown = fs.readFileSync(POLICY_SOURCE, 'utf8');
  if (/\bDRAFT\b|not in force|\[[^\]]*(to be|decide|confirm)[^\]]*\]/i.test(markdown)) { console.error('The Privacy Policy still reads as a draft or has a blank; it is not published.'); process.exit(1); }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), renderLegalPage(markdown));
  console.log(`privacy page: wrote ${path.join(outDir, 'index.html')}`);
}
