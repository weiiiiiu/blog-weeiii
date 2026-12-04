import fs from "fs";
import path from "path";

/** Parsed JSON, or null when the file does not exist. Other errors throw. */
export async function loadJson(filePath: string) {
  try {
    return JSON.parse(await fs.promises.readFile(filePath, "utf-8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      console.error(`[fs.ts] File not found ${filePath}`);
      return null;
    }
    throw err;
  }
}

/** writeJson("public/a.json", object). Throws so a failed write fails the build. */
export async function writeJson(filepath: string, data: unknown) {
  await fs.promises.mkdir(path.dirname(filepath), { recursive: true });
  await fs.promises.writeFile(filepath, JSON.stringify(data), "utf8");
}
