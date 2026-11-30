import { readFile, writeFile, copyFile } from "node:fs/promises";

const edits = [
  {
    path: "src/features/whatsapp-import/parser.ts",
    before: 'export const PARSER_VERSION = "0.3.0";',
    after: 'export const PARSER_VERSION = "0.4.0";'
  },
  {
    path: "src/features/whatsapp-import/importRepository.ts",
    before: '  const sourceHash = stableHash(normalizedText);',
    after: '  // Include parser version so old sessions are not reused after parser upgrades.\n  const sourceHash = stableHash(`${PARSER_VERSION}\\n${normalizedText}`);'
  }
];

// Validate every target before changing any file.
const staged = [];
for (const edit of edits) {
  const source = await readFile(edit.path, "utf8");
  const matches = source.split(edit.before).length - 1;
  if (matches !== 1) {
    throw new Error(
      `${edit.path}: expected exactly one target match, found ${matches}. ` +
      "No files have been modified. Check that the repository is on the expected M07 revision."
    );
  }
  staged.push({ ...edit, result: source.replace(edit.before, edit.after) });
}

for (const edit of staged) {
  await copyFile(edit.path, `${edit.path}.before-parser-v04.bak`);
}
for (const edit of staged) {
  await writeFile(edit.path, edit.result, "utf8");
}

console.log("Updated parser version to 0.4.0.");
console.log("New parser version now generates a new sourceHash, so stale 0.3.0 imports are not reopened.");
console.log("Backups created with .before-parser-v04.bak suffix.");
console.log("Next: npm test && npm run build");
