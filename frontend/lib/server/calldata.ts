/**
 * Minimal GenVM calldata decoder: enough to read a contract call `{ method, args }`.
 * Format (ULEB128 tag = value << 3 | type): 0 special, 1 positive int, 2 negative int, 3 bytes,
 * 4 string, 5 array, 6 map (key = ULEB length + UTF-8, no tag). It is checked in tests against
 * calldata produced by the real genlayer-js 2.0.0 client. Unknown or oversized input throws.
 */
export type CalldataValue = null | boolean | bigint | string | Uint8Array | CalldataValue[] | { [k: string]: CalldataValue };

const MAX_DEPTH = 8;
const MAX_ITEMS = 4096;

function uleb(buf: Uint8Array, pos: { i: number }): bigint {
  let result = 0n;
  let shift = 0n;
  for (let n = 0; n < 10; n++) {
    const b = buf[pos.i++];
    if (b === undefined) throw new Error("calldata: truncated");
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return result;
    shift += 7n;
  }
  throw new Error("calldata: integer too long");
}

function take(buf: Uint8Array, pos: { i: number }, n: number): Uint8Array {
  if (n < 0 || pos.i + n > buf.length) throw new Error("calldata: truncated");
  const out = buf.subarray(pos.i, pos.i + n);
  pos.i += n;
  return out;
}

function read(buf: Uint8Array, pos: { i: number }, depth: number): CalldataValue {
  if (depth > MAX_DEPTH) throw new Error("calldata: too deep");
  const tag = uleb(buf, pos);
  const type = Number(tag & 7n);
  const val = tag >> 3n;
  if (val > BigInt(buf.length) && type !== 1 && type !== 2 && type !== 0) throw new Error("calldata: length exceeds input");
  switch (type) {
    case 0:
      if (tag === 0n) return null;
      if (tag === 8n) return false;
      if (tag === 16n) return true;
      throw new Error("calldata: unsupported special value");
    case 1: return val;
    case 2: return -val - 1n;
    case 3: return take(buf, pos, Number(val)).slice();
    case 4: return new TextDecoder("utf-8", { fatal: true }).decode(take(buf, pos, Number(val)));
    case 5: {
      if (val > BigInt(MAX_ITEMS)) throw new Error("calldata: array too large");
      const out: CalldataValue[] = [];
      for (let k = 0n; k < val; k++) out.push(read(buf, pos, depth + 1));
      return out;
    }
    case 6: {
      if (val > BigInt(MAX_ITEMS)) throw new Error("calldata: map too large");
      const out: { [k: string]: CalldataValue } = {};
      for (let k = 0n; k < val; k++) {
        const len = uleb(buf, pos);
        const key = new TextDecoder("utf-8", { fatal: true }).decode(take(buf, pos, Number(len)));
        out[key] = read(buf, pos, depth + 1);
      }
      return out;
    }
    default: throw new Error("calldata: unsupported type");
  }
}

export function decodeCalldata(hexOrBytes: string | Uint8Array): CalldataValue {
  const buf = typeof hexOrBytes === "string" ? Uint8Array.from(Buffer.from(hexOrBytes.replace(/^0x/, ""), "hex")) : hexOrBytes;
  const pos = { i: 0 };
  const v = read(buf, pos, 0);
  if (pos.i !== buf.length) throw new Error("calldata: trailing bytes");
  return v;
}
