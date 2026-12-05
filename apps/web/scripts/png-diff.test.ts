import { describe, expect, it } from "bun:test";
import { deflateSync } from "node:zlib";
import { decodePng, diffPngBuffers } from "./png-diff";

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i += 1) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  // CRC is not validated by decodePng; leave zeroed in synthetic test chunks.
  return chunk;
}

function encodePng(options: {
  width: number;
  height: number;
  colorType: 0 | 2 | 4 | 6;
  rawScanlines: Uint8Array;
}): Uint8Array {
  const signature = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, options.width, false);
  ihdrView.setUint32(4, options.height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = options.colorType;
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = makeChunk("IHDR", ihdr);
  const idatChunk = makeChunk("IDAT", deflateSync(options.rawScanlines));
  const iendChunk = makeChunk("IEND", new Uint8Array(0));

  const out = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let offset = 0;
  for (const part of [signature, ihdrChunk, idatChunk, iendChunk]) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function encodeSolidRgbaPng(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
  overridePixel?: {
    x: number;
    y: number;
    rgba: readonly [number, number, number, number];
  },
): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x += 1) {
      const px =
        overridePixel && overridePixel.x === x && overridePixel.y === y
          ? overridePixel.rgba
          : rgba;
      const dst = rowStart + 1 + x * 4;
      raw[dst] = px[0];
      raw[dst + 1] = px[1];
      raw[dst + 2] = px[2];
      raw[dst + 3] = px[3];
    }
  }
  return encodePng({ width, height, colorType: 6, rawScanlines: raw });
}

describe("decodePng", () => {
  it("decodes 8-bit RGB (colorType 2) with Sub, Up, Average, and Paeth filters", () => {
    // 2x2 RGB image:
    // row 0: [10, 20, 30], [40, 50, 60]
    // row 1: [15, 25, 35], [45, 55, 65]
    // Use filter 1 (Sub) on row 0, filter 2 (Up) on row 1.
    const raw = new Uint8Array([
      1,
      10,
      20,
      30,
      30,
      30,
      30, // Sub: second pixel delta is +30,+30,+30
      2,
      5,
      5,
      5,
      5,
      5,
      5, // Up: each byte is +5 over row 0
    ]);
    const png = encodePng({
      width: 2,
      height: 2,
      colorType: 2,
      rawScanlines: raw,
    });
    const decoded = decodePng(png);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(Array.from(decoded.data)).toEqual([
      10, 20, 30, 255, 40, 50, 60, 255, 15, 25, 35, 255, 45, 55, 65, 255,
    ]);
  });

  it("decodes Average (3) and Paeth (4) filters on grayscale+alpha (colorType 4)", () => {
    // 2x2 Grayscale+Alpha:
    // row 0: [100, 255], [120, 255] (filter 0)
    // row 1: [110, 255], [130, 255]
    //   pixel (0,1) filter 3 (Average): a=0, b=100 -> avg=50 -> x=60; alpha: a=0, b=255 -> avg=127 -> x=128
    //   pixel (1,1) filter 3 (Average): a=110, b=120 -> avg=115 -> x=15; alpha: a=255, b=255 -> avg=255 -> x=0
    const rawAvg = new Uint8Array([0, 100, 255, 120, 255, 3, 60, 128, 15, 0]);
    const decodedAvg = decodePng(
      encodePng({ width: 2, height: 2, colorType: 4, rawScanlines: rawAvg }),
    );
    expect(Array.from(decodedAvg.data)).toEqual([
      100, 100, 100, 255, 120, 120, 120, 255, 110, 110, 110, 255, 130, 130, 130,
      255,
    ]);

    // Filter 4 (Paeth) on row 1:
    // pixel (0,1): a=0, b=100, c=0 -> paeth=100 -> x=10; alpha: b=255 -> x=0
    // pixel (1,1): a=110, b=120, c=100 -> p=130, pa=20, pb=10, pc=30 -> paeth=120 -> x=10; alpha: x=0
    const rawPaeth = new Uint8Array([0, 100, 255, 120, 255, 4, 10, 0, 10, 0]);
    const decodedPaeth = decodePng(
      encodePng({ width: 2, height: 2, colorType: 4, rawScanlines: rawPaeth }),
    );
    expect(Array.from(decodedPaeth.data)).toEqual([
      100, 100, 100, 255, 120, 120, 120, 255, 110, 110, 110, 255, 130, 130, 130,
      255,
    ]);
  });

  it("rejects invalid PNG signatures", () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3, 4]))).toThrow(
      /Invalid PNG signature/,
    );
  });
});

describe("diffPngBuffers", () => {
  it("passes with zero diff on identical images", () => {
    const a = encodeSolidRgbaPng(4, 4, [12, 34, 56, 255]);
    const b = encodeSolidRgbaPng(4, 4, [12, 34, 56, 255]);
    const result = diffPngBuffers(a, b);
    expect(result).toEqual({
      width: 4,
      height: 4,
      totalPixels: 16,
      diffPixels: 0,
      diffRatio: 0,
      maxChannelDelta: 0,
      dimensionMismatch: false,
      passed: true,
    });
  });

  it("ignores per-channel deltas within channelTolerance", () => {
    const a = encodeSolidRgbaPng(4, 4, [100, 100, 100, 255]);
    const b = encodeSolidRgbaPng(4, 4, [100, 100, 100, 255], {
      x: 1,
      y: 2,
      rgba: [102, 99, 101, 255],
    });
    const within = diffPngBuffers(a, b, {
      channelTolerance: 2,
      maxDiffRatio: 0,
    });
    expect(within.diffPixels).toBe(0);
    expect(within.maxChannelDelta).toBe(2);
    expect(within.passed).toBe(true);

    const strict = diffPngBuffers(a, b, {
      channelTolerance: 0,
      maxDiffRatio: 0,
    });
    expect(strict.diffPixels).toBe(1);
    expect(strict.passed).toBe(false);
  });

  it("fails when differing pixel ratio exceeds maxDiffRatio and passes when within threshold", () => {
    // 4x4 = 16 pixels, 1 pixel differs -> diffRatio = 1/16 = 0.0625
    const a = encodeSolidRgbaPng(4, 4, [0, 0, 0, 255]);
    const b = encodeSolidRgbaPng(4, 4, [0, 0, 0, 255], {
      x: 0,
      y: 0,
      rgba: [255, 0, 0, 255],
    });

    const fail = diffPngBuffers(a, b, {
      channelTolerance: 2,
      maxDiffRatio: 0.05,
    });
    expect(fail.diffPixels).toBe(1);
    expect(fail.diffRatio).toBeCloseTo(1 / 16, 6);
    expect(fail.maxChannelDelta).toBe(255);
    expect(fail.passed).toBe(false);

    const pass = diffPngBuffers(a, b, {
      channelTolerance: 2,
      maxDiffRatio: 0.07,
    });
    expect(pass.passed).toBe(true);
  });

  it("fails immediately on dimension mismatch", () => {
    const a = encodeSolidRgbaPng(4, 4, [0, 0, 0, 255]);
    const b = encodeSolidRgbaPng(5, 4, [0, 0, 0, 255]);
    const result = diffPngBuffers(a, b);
    expect(result.dimensionMismatch).toBe(true);
    expect(result.passed).toBe(false);
  });
});
