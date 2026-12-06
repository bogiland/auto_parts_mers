import { realpath, readFile } from "node:fs/promises";
import path from "node:path";

const types: Record<string, string> = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".avif": "image/avif" };

/** Only public raster uploads; resolve symlinks before reading. */
export async function publicUpload(segments: string[]) {
  if (!segments.length || segments.some((s) => !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(s))) return null;
  const type = types[path.extname(segments.at(-1)!).toLowerCase()];
  if (!type) return null;
  try {
    const root = await realpath(path.join(process.cwd(), "public", "uploads"));
    const file = await realpath(path.join(root, ...segments));
    const relative = path.relative(root, file);
    if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
    return { bytes: await readFile(file), type };
  } catch { return null; }
}
