// Idempotent codemod for literal JSX copy; dynamic/business copy stays in its data source.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
const dictionary = ts.createSourceFile("dictionary.ts", fs.readFileSync("src/lib/dictionaries.ts", "utf8"), ts.ScriptTarget.Latest, true);
const keys = new Set();
function collect(node) { if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)) keys.add(node.name.text); ts.forEachChild(node, collect); }
collect(dictionary);
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory() ? (item.name === "admin" ? [] : walk(path.join(dir, item.name))) : item.name.endsWith(".tsx") ? [path.join(dir, item.name)] : []); }
let count = 0;
for (const file of [...walk("src/components"), ...walk("src/app/[lang]")]) {
  if (file.endsWith(`${path.sep}T.tsx`)) continue;
  let text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\uFEFF(?="use client")/g, "");
  if (text.startsWith('import { T }') && text.includes('"use client";')) {
    text = '"use client";\n' + text.replace('"use client";', "");
    fs.writeFileSync(file, text);
  }
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];
  function visit(node) {
    if (file.includes(`${path.sep}header${path.sep}`) || file.endsWith("site-footer.tsx")) {
      if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent) && node.expression && ["label", "link.label", "item.label", "item.title"].includes(node.expression.getText(source))) {
        edits.push({ from: node.getStart(source), to: node.end, value: `<T text={${node.expression.getText(source)}} />` });
      }
    }
    if (ts.isJsxText(node)) {
      const raw = node.getText(source), key = raw.replace(/\s+/g, " ").trim();
      if (keys.has(key)) edits.push({ from: node.getStart(source), to: node.end, value: `<T text=${JSON.stringify(key)} />` });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (!edits.length) continue;
  for (const edit of edits.sort((a,b) => b.from-a.from)) text = text.slice(0,edit.from)+edit.value+text.slice(edit.to);
  if (!text.includes('import { T }')) {
    const at = text.startsWith('"use client";') ? text.indexOf("\n") + 1 : 0;
    text = text.slice(0,at)+'import { T } from "@/components/ui/T";\n'+text.slice(at);
  }
  fs.writeFileSync(file,text); count += edits.length;
}
console.log(`Localized ${count} literal labels`);
