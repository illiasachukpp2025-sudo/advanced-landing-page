"use strict";

function parseBinaryStl(buffer) {
  if (buffer.byteLength < 84) return null;

  const view = new DataView(buffer);
  const triangleCount = view.getUint32(80, true);
  if (84 + triangleCount * 50 !== buffer.byteLength) return null;

  let volume = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = 0; i < triangleCount; i += 1) {
    const offset = 84 + i * 50 + 12;
    const ax = view.getFloat32(offset, true);
    const ay = view.getFloat32(offset + 4, true);
    const az = view.getFloat32(offset + 8, true);
    const bx = view.getFloat32(offset + 12, true);
    const by = view.getFloat32(offset + 16, true);
    const bz = view.getFloat32(offset + 20, true);
    const cx = view.getFloat32(offset + 24, true);
    const cy = view.getFloat32(offset + 28, true);
    const cz = view.getFloat32(offset + 32, true);

    minX = Math.min(minX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz);
    maxX = Math.max(maxX, ax, bx, cx);
    maxY = Math.max(maxY, ay, by, cy);
    maxZ = Math.max(maxZ, az, bz, cz);

    volume += (ax * (by * cz - bz * cy)
      - ay * (bx * cz - bz * cx)
      + az * (bx * cy - by * cx)) / 6;
  }

  return {
    volumeCm3: Math.abs(volume) / 1000,
    sizeMm: [maxX - minX, maxY - minY, maxZ - minZ],
  };
}

function parseAsciiStl(text) {
  const matches = text.matchAll(/vertex\s+([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*/gi);
  let vertexCount = 0;
  let volume = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let ax, ay, az, bx, by, bz;

  for (const match of matches) {
    const x = Number(match[1]);
    const y = Number(match[2]);
    const z = Number(match[3]);

    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);

    if (vertexCount % 3 === 0) {
      ax = x;
      ay = y;
      az = z;
    } else if (vertexCount % 3 === 1) {
      bx = x;
      by = y;
      bz = z;
    } else {
      volume += (ax * (by * z - bz * y)
        - ay * (bx * z - bz * x)
        + az * (bx * y - by * x)) / 6;
    }

    vertexCount += 1;
  }

  if (vertexCount < 3 || vertexCount % 3 !== 0) return null;

  return {
    volumeCm3: Math.abs(volume) / 1000,
    sizeMm: [maxX - minX, maxY - minY, maxZ - minZ],
  };
}

self.addEventListener("message", (event) => {
  try {
    const buffer = event.data;
    let result = parseBinaryStl(buffer);
    if (!result) {
      result = parseAsciiStl(new TextDecoder("utf-8").decode(buffer));
    }
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Не вдалося прочитати STL.",
    });
  }
});
