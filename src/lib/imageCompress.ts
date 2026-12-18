export interface CompressedPhotoResult {
  file: File;
  previewUrl: string;
  title: string;
  aspect: number;
}

/**
 * Compresses an image file on an offscreen canvas (max 960px, JPEG 0.82)
 * so couple photos upload fast on mobile and load smoothly as Three.js textures.
 */
export async function compressImageFile(
  file: File,
  maxDim = 960,
  quality = 0.82
): Promise<CompressedPhotoResult | null> {
  if (!file.type.startsWith('image/')) return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width || 640;
    const natH = img.naturalHeight || img.height || 640;
    const ratio = Math.min(1, maxDim / Math.max(natW, natH));
    const width = Math.max(1, Math.round(natW * ratio));
    const height = Math.max(1, Math.round(natH * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (!blob) return null;

    const cleanTitle =
      file.name.replace(/\.[^.]+$/, '').slice(0, 44) || 'Kỷ niệm Giáng Sinh';
    const outFile = new File([blob], `${cleanTitle}.jpg`, {
      type: 'image/jpeg',
    });
    const previewUrl = URL.createObjectURL(blob);

    return {
      file: outFile,
      previewUrl,
      title: cleanTitle,
      aspect: natW / natH,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

