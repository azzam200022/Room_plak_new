import fs from 'node:fs';

export const MAX_SHORT_VIDEO_SECONDS = 60;

/**
 * Reads an MP4/MOV file's top-level atoms with bounded buffer reads to extract
 * duration in seconds from moov -> mvhd without loading the entire file into RAM.
 */
export function extractMp4DurationSeconds(filePath: string): number | null {
  let fd: number | null = null;
  try {
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    if (fileSize < 16) return null;

    fd = fs.openSync(filePath, 'r');
    const headerBuf = Buffer.alloc(16);

    const readBoxHeader = (offset: number): { type: string; size: number; headerSize: number } | null => {
      if (offset + 8 > fileSize) return null;
      const toRead = Math.min(16, fileSize - offset);
      const bytesRead = fs.readSync(fd!, headerBuf, 0, toRead, offset);
      if (bytesRead < 8) return null;

      let size = headerBuf.readUInt32BE(0);
      const type = headerBuf.toString('ascii', 4, 8);
      let headerSize = 8;

      if (size === 1) {
        if (bytesRead < 16) return null;
        const bigSize = headerBuf.readBigUInt64BE(8);
        if (bigSize > BigInt(Number.MAX_SAFE_INTEGER)) return null;
        size = Number(bigSize);
        headerSize = 16;
      } else if (size === 0) {
        size = fileSize - offset;
      }

      if (size < headerSize || offset + size > fileSize) return null;
      return { type, size, headerSize };
    };

    const parseMvhd = (offset: number, size: number): number | null => {
      const readLen = Math.min(size, 40);
      if (readLen < 20) return null;
      const buf = Buffer.alloc(readLen);
      const bytesRead = fs.readSync(fd!, buf, 0, readLen, offset);
      if (bytesRead < 20) return null;

      const version = buf.readUInt8(0);
      if (version === 0 && bytesRead >= 20) {
        const timescale = buf.readUInt32BE(12);
        const duration = buf.readUInt32BE(16);
        if (timescale > 0 && duration > 0) return duration / timescale;
      } else if (version === 1 && bytesRead >= 32) {
        const timescale = buf.readUInt32BE(20);
        const durationBig = buf.readBigUInt64BE(24);
        const duration = Number(durationBig);
        if (timescale > 0 && Number.isFinite(duration) && duration > 0) {
          return duration / timescale;
        }
      }
      return null;
    };

    let offset = 0;
    let steps = 0;
    while (offset < fileSize && steps < 200) {
      steps += 1;
      const box = readBoxHeader(offset);
      if (!box) break;

      if (box.type === 'moov') {
        const moovEnd = offset + box.size;
        let childOffset = offset + box.headerSize;
        let childSteps = 0;
        while (childOffset < moovEnd && childSteps < 200) {
          childSteps += 1;
          const child = readBoxHeader(childOffset);
          if (!child) break;
          if (child.type === 'mvhd') {
            return parseMvhd(childOffset + child.headerSize, child.size - child.headerSize);
          }
          childOffset += child.size;
        }
        return null;
      }
      offset += box.size;
    }

    return null;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors
      }
    }
  }
}
