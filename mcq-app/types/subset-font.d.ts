declare module "subset-font" {
  function subsetFont(
    buffer: Buffer,
    text: string,
    options?: { targetFormat?: "sfnt" | "truetype" | "woff" | "woff2" },
  ): Promise<Buffer>;
  export default subsetFont;
}
