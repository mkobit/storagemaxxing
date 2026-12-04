import { inflateSync } from "node:zlib";

const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

export interface PngDiffOptions {
  /**
   * Maximum per-channel (R, G, B, A) absolute difference (0..255) ignored per pixel.
   * Defaults to `2`.
   */
  readonly channelTolerance?: number;
  /**
   * Maximum fraction of differing pixels (0..1) allowed before failing.
   * Defaults to `0.005` (0.5%).
   */
  readonly maxDiffRatio?: number;
}

export interface PngDiffResult {
  readonly width: number;
  readonly height: number;
  readonly totalPixels: number;
  readonly diffPixels: number;
  readonly diffRatio: number;
  readonly maxChannelDelta: number;
  readonly dimensionMismatch: boolean;
  readonly passed: boolean;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function channelsForColorType(colorType: number): number {
  switch (colorType) {
    case 0:
      return 1;
    case 2:
      return 3;
    case 4:
      return 2;
    case 6:
      return 4;
    default:
      throw new Error(`Unsupported PNG color type: ${colorType}`);
  }
}

function hasPngSignature(buffer: Uint8Array): boolean {
  if (buffer.length < PNG_SIGNATURE.length) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (buffer[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function readUint32BE(buffer: Uint8Array, offset: number): number {
  return (
    ((buffer[offset]! << 24) |
      (buffer[offset + 1]! << 16) |
      (buffer[offset + 2]! << 8) |
      buffer[offset + 3]!) >>>
    0
  );
}

/**
 * Decodes an 8-bit non-interlaced PNG buffer into tightly packed RGBA pixels.
 */
export function decodePng(buffer: Uint8Array): DecodedPng {
  if (!hasPngSignature(buffer)) {
    throw new Error("Invalid PNG signature");
  }

  let offset = PNG_SIGNATURE.length;
  let width = 0;
  let height = 0;
  let colorType = -1;
  let hasIhdr = false;
  const idatChunks: Uint8Array[] = [];

  while (offset + 12 <= buffer.length) {
    const length = readUint32BE(buffer, offset);
    const type = String.fromCharCode(
      buffer[offset + 4]!,
      buffer[offset + 5]!,
      buffer[offset + 6]!,
      buffer[offset + 7]!,
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) {
      throw new Error(`Truncated PNG chunk: ${type}`);
    }

    if (type === "IHDR") {
      if (length < 13) {
        throw new Error("Invalid PNG IHDR chunk length");
      }
      width = readUint32BE(buffer, dataStart);
      height = readUint32BE(buffer, dataStart + 4);
      const bitDepth = buffer[dataStart + 8]!;
      colorType = buffer[dataStart + 9]!;
      const compression = buffer[dataStart + 10]!;
      const filter = buffer[dataStart + 11]!;
      const interlace = buffer[dataStart + 12]!;

      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth: ${bitDepth}`);
      }
      if (compression !== 0) {
        throw new Error(`Unsupported PNG compression method: ${compression}`);
      }
      if (filter !== 0) {
        throw new Error(`Unsupported PNG filter method: ${filter}`);
      }
      if (interlace !== 0) {
        throw new Error(`Unsupported interlaced PNG: ${interlace}`);
      }
      channelsForColorType(colorType);
      hasIhdr = true;
    } else if (type === "IDAT") {
      idatChunks.push(buffer.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }

  if (!hasIhdr || width === 0 || height === 0) {
    throw new Error("Missing or invalid PNG IHDR chunk");
  }
  if (idatChunks.length === 0) {
    throw new Error("Missing PNG IDAT chunk");
  }

  const totalIdatLength = idatChunks.reduce((sum, c) => sum + c.length, 0);
  const compressed = new Uint8Array(totalIdatLength);
  let writeOffset = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, writeOffset);
    writeOffset += chunk.length;
  }

  const raw = inflateSync(compressed);
  const channels = channelsForColorType(colorType);
  const stride = width * channels;
  const expectedRawLength = height * (1 + stride);
  if (raw.length < expectedRawLength) {
    throw new Error(
      `Truncated PNG image data: expected ${expectedRawLength} bytes, got ${raw.length}`,
    );
  }

  const rgba = new Uint8Array(width * height * 4);
  let prevRow = new Uint8Array(stride);
  let currRow = new Uint8Array(stride);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + stride);
    const filterType = raw[rowStart]!;

    for (let i = 0; i < stride; i += 1) {
      const x = raw[rowStart + 1 + i]!;
      const a = i >= channels ? currRow[i - channels]! : 0;
      const b = y > 0 ? prevRow[i]! : 0;
      const c = y > 0 && i >= channels ? prevRow[i - channels]! : 0;

      let recon: number;
      switch (filterType) {
        case 0:
          recon = x;
          break;
        case 1:
          recon = (x + a) & 0xff;
          break;
        case 2:
          recon = (x + b) & 0xff;
          break;
        case 3:
          recon = (x + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          recon = (x + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG scanline filter: ${filterType}`);
      }
      currRow[i] = recon;
    }

    const rgbaRowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const srcIdx = x * channels;
      const dstIdx = rgbaRowOffset + x * 4;
      if (colorType === 0) {
        const v = currRow[srcIdx]!;
        rgba[dstIdx] = v;
        rgba[dstIdx + 1] = v;
        rgba[dstIdx + 2] = v;
        rgba[dstIdx + 3] = 255;
      } else if (colorType === 2) {
        rgba[dstIdx] = currRow[srcIdx]!;
        rgba[dstIdx + 1] = currRow[srcIdx + 1]!;
        rgba[dstIdx + 2] = currRow[srcIdx + 2]!;
        rgba[dstIdx + 3] = 255;
      } else if (colorType === 4) {
        const v = currRow[srcIdx]!;
        rgba[dstIdx] = v;
        rgba[dstIdx + 1] = v;
        rgba[dstIdx + 2] = v;
        rgba[dstIdx + 3] = currRow[srcIdx + 1]!;
      } else {
        rgba[dstIdx] = currRow[srcIdx]!;
        rgba[dstIdx + 1] = currRow[srcIdx + 1]!;
        rgba[dstIdx + 2] = currRow[srcIdx + 2]!;
        rgba[dstIdx + 3] = currRow[srcIdx + 3]!;
      }
    }

    const tmp = prevRow;
    prevRow = currRow;
    currRow = tmp;
  }

  return { width, height, data: rgba };
}

/**
 * Compares two PNG buffers pixel-by-pixel against a configurable threshold.
 */
export function diffPngBuffers(
  actual: Uint8Array,
  expected: Uint8Array,
  options: PngDiffOptions = {},
): PngDiffResult {
  const channelTolerance = options.channelTolerance ?? 2;
  const maxDiffRatio = options.maxDiffRatio ?? 0.005;

  const actualPng = decodePng(actual);
  const expectedPng = decodePng(expected);

  if (
    actualPng.width !== expectedPng.width ||
    actualPng.height !== expectedPng.height
  ) {
    const totalPixels = Math.max(
      actualPng.width * actualPng.height,
      expectedPng.width * expectedPng.height,
    );
    return {
      width: actualPng.width,
      height: actualPng.height,
      totalPixels,
      diffPixels: totalPixels,
      diffRatio: 1,
      maxChannelDelta: 255,
      dimensionMismatch: true,
      passed: false,
    };
  }

  const totalPixels = actualPng.width * actualPng.height;
  let diffPixels = 0;
  let maxChannelDelta = 0;

  for (let i = 0; i < actualPng.data.length; i += 4) {
    const dr = Math.abs(actualPng.data[i]! - expectedPng.data[i]!);
    const dg = Math.abs(actualPng.data[i + 1]! - expectedPng.data[i + 1]!);
    const db = Math.abs(actualPng.data[i + 2]! - expectedPng.data[i + 2]!);
    const da = Math.abs(actualPng.data[i + 3]! - expectedPng.data[i + 3]!);
    const pixelMaxDelta = Math.max(dr, dg, db, da);
    if (pixelMaxDelta > maxChannelDelta) {
      maxChannelDelta = pixelMaxDelta;
    }
    if (pixelMaxDelta > channelTolerance) {
      diffPixels += 1;
    }
  }

  const diffRatio = totalPixels === 0 ? 0 : diffPixels / totalPixels;
  return {
    width: actualPng.width,
    height: actualPng.height,
    totalPixels,
    diffPixels,
    diffRatio,
    maxChannelDelta,
    dimensionMismatch: false,
    passed: diffRatio <= maxDiffRatio,
  };
}
