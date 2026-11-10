/**
 * Réduction d'une photo dans le navigateur avant envoi.
 * Une photo de téléphone pèse 3 à 10 Mo : au-delà de 4,5 Mo la requête
 * est coupée par l'hébergeur (le navigateur affiche « Failed to fetch »)
 * et, sur un réseau mobile, l'envoi prend de longues secondes. Un menu
 * reste parfaitement lisible à 1600 px de côté en JPEG (~300 Ko).
 */
const MAX_SIDE = 1600;

/** Taille maximale de la data URL envoyée (caractères). */
export const MAX_IMAGE_DATA_URL_LENGTH = 3_000_000;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image_unreadable"));
    };
    image.src = url;
  });
}

/** Renvoie une data URL JPEG réduite. Lève "image_unreadable" ou "image_too_large". */
export async function compressImage(file: Blob): Promise<string> {
  const image = await loadImage(file);
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height) throw new Error("image_unreadable");

  let side = MAX_SIDE;
  for (const quality of [0.82, 0.7, 0.55]) {
    const scale = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image_unreadable");
    // Fond blanc : un PNG transparent ne devient pas noir en JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= MAX_IMAGE_DATA_URL_LENGTH) return dataUrl;
    side = Math.round(side * 0.8);
  }
  throw new Error("image_too_large");
}
