// Bound the amount of work for one GIF, keeping its aspect ratio and every timeline frame.
// PNG/JPEG export keeps its existing 4000px limit.
export function gifDimensions(width, height, frameCount, mobile = false, retryScale = 1) {
  const count = Math.max(1, frameCount);
  const perFrame = count === 1
    ? (mobile ? 6_000_000 : 16_000_000)
    : Math.min(mobile ? 4_000_000 : 8_000_000, Math.floor((mobile ? 96_000_000 : 160_000_000) / count));
  const scale = Math.min(1, 4000 / Math.max(width,height), Math.sqrt(perFrame/(width*height))) * retryScale;
  return [Math.max(1,Math.floor(width*scale)), Math.max(1,Math.floor(height*scale))];
}
