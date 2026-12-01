/**
 * Figma rotation and position for a clockwise rotation (CSS convention) around the layer's centre.
 * Figma rotates counter-clockwise around the top-left corner, so x and y are corrected.
 */
export function rotateAroundCentre(box: { x: number; y: number; width: number; height: number }, degrees: number) {
  const { x, y, width: w, height: h } = box;
  const rotation = -degrees;
  const r = (rotation * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return { rotation, x: x + w / 2 - c * w / 2 - s * h / 2, y: y + h / 2 + s * w / 2 - c * h / 2 };
}
