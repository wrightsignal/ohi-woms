/** Phone photos are often 4-12 MB. Shrink them before upload so they go through on weak signal. */

const MAX_SIDE = 2000;
const QUALITY = 0.8;

export async function prepareFile(file: File): Promise<{ blob: Blob; name: string; type: string }> {
  const isPhoto = file.type.startsWith("image/") && file.type !== "image/gif" && file.type !== "image/svg+xml";
  if (!isPhoto) return { blob: file, name: file.name, type: file.type || "application/octet-stream" };

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return { blob: file, name: file.name, type: file.type };
    return { blob, name: file.name.replace(/\.[^.]+$/, "") + ".jpg", type: "image/jpeg" };
  } catch {
    // Formats the browser can't decode (some HEIC) upload as-is.
    return { blob: file, name: file.name, type: file.type };
  }
}

/** Storage-safe file name: letters, numbers, dot, dash, underscore. */
export function safeFileName(name: string): string {
  const cleaned = name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
  return cleaned.slice(-100) || "file";
}
