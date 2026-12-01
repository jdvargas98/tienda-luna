const designFolders = new Map([
  ["diseno_1", "diseno-1"],
  ["diseno_2", "diseno-2"],
]);

const colors = new Set(["dorado", "verde", "rojo", "plateado"]);

export function hasOrnamentPhotos(design) {
  return designFolders.has(design);
}

export function ornamentPhotoPath(design, color) {
  if (!hasOrnamentPhotos(design) || !colors.has(color)) return "";
  return `/assets/img/productos/bolas-navidenas-personalizadas/${designFolders.get(design)}/${color}.webp`;
}
