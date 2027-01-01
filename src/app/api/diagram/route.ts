import { NextResponse } from "next/server";
import zlib from "node:zlib";

const ALLOWED_PREFIX = "https://huggingface.co/datasets/soughed/jee-main-questions/";
const WHITE_THRESHOLD = 242;
const ALPHA_THRESHOLD = 20;
const CROP_PADDING = 16;

// Precompute CRC-32 lookup table for valid PNG chunk encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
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

/**
 * Trim huge A4 white margins from 8-bit RGB/RGBA PNGs and flatten onto clean white.
 * Returns original buffer untouched if the format isn't standard non-interlaced 8-bit RGB/RGBA
 * or if the image is already tightly cropped.
 */
function autoTrimPng(input: Buffer): Buffer {
  // Check PNG signature
  if (
    input.length < 33 ||
    input[0] !== 0x89 ||
    input[1] !== 0x50 ||
    input[2] !== 0x4e ||
    input[3] !== 0x47
  ) {
    return input;
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatParts: Buffer[] = [];

  let offset = 8;
  while (offset + 8 <= input.length) {
    const length = input.readUInt32BE(offset);
    const type = input.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > input.length) break;

    if (type === "IHDR" && length >= 13) {
      width = input.readUInt32BE(dataStart);
      height = input.readUInt32BE(dataStart + 4);
      bitDepth = input[dataStart + 8];
      colorType = input[dataStart + 9];
      interlace = input[dataStart + 12];
    } else if (type === "IDAT") {
      idatParts.push(input.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }

  if (
    width <= 0 ||
    height <= 0 ||
    width * height > 4_000_000 ||
    bitDepth !== 8 ||
    (colorType !== 2 && colorType !== 6) ||
    interlace !== 0 ||
    idatParts.length === 0
  ) {
    return input;
  }

  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) {
    return input;
  }

  const pixels = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcStart = y * (stride + 1) + 1;
    const dstStart = y * stride;
    const prevStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const val = raw[srcStart + x];
      const left = x >= bpp ? pixels[dstStart + x - bpp] : 0;
      const up = y > 0 ? pixels[prevStart + x] : 0;
      const upLeft = y > 0 && x >= bpp ? pixels[prevStart + x - bpp] : 0;

      let decoded = val;
      if (filter === 1) decoded = (val + left) & 0xff;
      else if (filter === 2) decoded = (val + up) & 0xff;
      else if (filter === 3) decoded = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) decoded = (val + paethPredictor(left, up, upLeft)) & 0xff;

      pixels[dstStart + x] = decoded;
    }
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowBase = y * stride;
    for (let x = 0; x < width; x++) {
      const idx = rowBase + x * bpp;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      const a = bpp === 4 ? pixels[idx + 3] : 255;

      if (a > ALPHA_THRESHOLD && (r < WHITE_THRESHOLD || g < WHITE_THRESHOLD || b < WHITE_THRESHOLD)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return input;
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;

  // Skip re-encoding if image is already compact with < 25% whitespace margin
  if (width < 600 && height < 500 && contentW > width * 0.72 && contentH > height * 0.72) {
    return input;
  }

  const outW = contentW + CROP_PADDING * 2;
  const outH = contentH + CROP_PADDING * 2;
  const outStride = outW * 3;
  const scanlines = Buffer.alloc(outH * (outStride + 1));

  // Fill white canvas background (filter 0 + 255 RGB)
  scanlines.fill(255);
  for (let y = 0; y < outH; y++) {
    scanlines[y * (outStride + 1)] = 0;
  }

  for (let cy = 0; cy < contentH; cy++) {
    const srcRow = (minY + cy) * stride;
    const dstRow = (cy + CROP_PADDING) * (outStride + 1) + 1 + CROP_PADDING * 3;
    for (let cx = 0; cx < contentW; cx++) {
      const sIdx = srcRow + (minX + cx) * bpp;
      const dIdx = dstRow + cx * 3;
      const a = bpp === 4 ? pixels[sIdx + 3] / 255 : 1;
      const invA = 1 - a;
      scanlines[dIdx] = Math.round(pixels[sIdx] * a + 255 * invA);
      scanlines[dIdx + 1] = Math.round(pixels[sIdx + 1] * a + 255 * invA);
      scanlines[dIdx + 2] = Math.round(pixels[sIdx + 2] * a + 255 * invA);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(outW, 0);
  ihdr.writeUInt32BE(outH, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // non-interlaced

  const idat = zlib.deflateSync(scanlines, { level: 6 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const target = searchParams.get("u")?.trim() ?? "";

  if (!target.startsWith(ALLOWED_PREFIX)) {
    return NextResponse.json({ error: "Invalid diagram source" }, { status: 400 });
  }

  try {
    const upstream = await fetch(target, {
      headers: { Accept: "image/*" },
      next: { revalidate: 86400 },
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "Upstream image unavailable" }, { status: upstream.status });
    }

    const rawBuf = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get("content-type") || "image/png";

    const isPng =
      rawBuf.length > 8 &&
      rawBuf[0] === 0x89 &&
      rawBuf[1] === 0x50 &&
      rawBuf[2] === 0x4e &&
      rawBuf[3] === 0x47;

    let bodyBytes: Buffer = rawBuf;
    let outType = contentType;
    if (isPng) {
      try {
        bodyBytes = autoTrimPng(rawBuf);
        outType = "image/png";
      } catch {
        bodyBytes = rawBuf;
      }
    }

    return new NextResponse(new Uint8Array(bodyBytes), {
      status: 200,
      headers: {
        "Content-Type": outType,
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to load diagram" }, { status: 502 });
  }
}
