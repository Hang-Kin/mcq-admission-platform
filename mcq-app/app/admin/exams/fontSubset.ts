import subsetFont from "subset-font";

/**
 * Shrink a label font with HarfBuzz before it is embedded.
 * pdf-lib's own subset of these CFF fonts writes outlines that viewers cannot paint,
 * so the already-small font is embedded later with subset: false.
 * HarfBuzz keeps the advance widths of the glyphs it keeps.
 */
export async function subsetLabelFont(fontBytes: Uint8Array, text: string): Promise<Uint8Array> {
  const unique = [...new Set(text)].join("");
  const subset = await subsetFont(Buffer.from(fontBytes), unique.length > 0 ? unique : " ", {
    targetFormat: "sfnt",
  });
  return new Uint8Array(subset);
}
