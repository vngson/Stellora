import sharp from "sharp";
import { writeFile } from "node:fs/promises";
const source = new URL("../apps/web/public/brand-0.webp", import.meta.url);
const target = new URL("../apps/web/app/", import.meta.url);
const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map((size) =>
    sharp(source.pathname)
      .resize(size, size, { fit: "contain", background: "#fffdfa" })
      .ensureAlpha()
      .png()
      .toBuffer(),
  ),
);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
images.forEach((png, i) => {
  const at = 6 + 16 * i;
  header[at] = sizes[i];
  header[at + 1] = sizes[i];
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(png.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
await writeFile(
  new URL("favicon.ico", target),
  Buffer.concat([header, ...images]),
);
for (const [name, size] of [
  ["icon.png", 192],
  ["apple-icon.png", 180],
])
  await sharp(source.pathname)
    .resize(size, size, { fit: "contain", background: "#fffdfa" })
    .png()
    .toFile(new URL(name, target).pathname);
console.log(
  "Generated browser and home-screen icons from the original Stellora logo.",
);
