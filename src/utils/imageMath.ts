// Pure image geometry math (no React Native imports) so it can be unit-tested in tests/run.ts.

export const PROOF_W = 800;
export const PROOF_H = 600;
export const SIGNATURE_MAX_W = 800;

/**
 * Computes safe integer centre-crop coordinates strictly inside [0..w] x [0..h].
 * Using Math.floor guarantees originX + width <= w and originY + height <= h on Android Bitmap.createBitmap.
 */
export function computeCentreCrop(w: number, h: number, targetRatio = PROOF_W / PROOF_H) {
  const safeW = Math.max(1, Math.floor(w));
  const safeH = Math.max(1, Math.floor(h));
  let cropW = safeW;
  let cropH = safeH;
  if (safeW / safeH > targetRatio) {
    cropW = Math.max(1, Math.min(safeW, Math.floor(safeH * targetRatio)));
  } else {
    cropH = Math.max(1, Math.min(safeH, Math.floor(safeW / targetRatio)));
  }
  const originX = Math.max(0, Math.floor((safeW - cropW) / 2));
  const originY = Math.max(0, Math.floor((safeH - cropH) / 2));
  return {
    originX,
    originY,
    width: Math.min(cropW, safeW - originX),
    height: Math.min(cropH, safeH - originY),
  };
}
