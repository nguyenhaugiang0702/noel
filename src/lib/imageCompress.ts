export interface CompressedPhotoResult {
  id: string;
  file: File;
  previewUrl: string;
  title: string;
  aspect: number;
}

const IMAGE_NAME_RE = /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i;
const DIRECT_PASSTHROUGH_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_PASSTHROUGH_BYTES = 2 * 1024 * 1024;

function makePhotoId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function loadImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
} | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });
    const width = img.naturalWidth || img.width || 640;
    const height = img.naturalHeight || img.height || 640;
    return {
      source: img,
      width,
      height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width || 640,
        height: bitmap.height || 640,
        cleanup: () => bitmap.close(),
      };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Compresses an image file on an offscreen canvas (max 880px, JPEG 0.8)
 * so couple photos upload fast on mobile and render reliable previews.
 */
export async function compressImageFile(
  file: File,
  maxDim = 880,
  quality = 0.8
): Promise<CompressedPhotoResult | null> {
  const isImage =
    file.type.startsWith('image/') || IMAGE_NAME_RE.test(file.name);
  if (!isImage) return null;

  const cleanTitle =
    file.name.replace(/\.[^.]+$/, '').slice(0, 44) || 'Kỷ niệm Giáng Sinh';

  const loaded = await loadImageSource(file);
  if (loaded) {
    try {
      const natW = loaded.width;
      const natH = loaded.height;
      const ratio = Math.min(1, maxDim / Math.max(natW, natH));
      const width = Math.max(1, Math.round(natW * ratio));
      const height = Math.max(1, Math.round(natH * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(loaded.source, 0, 0, width, height);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', quality)
        );
        if (blob) {
          const outFile = new File([blob], `${cleanTitle}.jpg`, {
            type: 'image/jpeg',
          });
          const previewUrl = canvas.toDataURL('image/jpeg', quality);
          return {
            id: makePhotoId(),
            file: outFile,
            previewUrl,
            title: cleanTitle,
            aspect: natW / natH,
          };
        }
      }
    } catch {
      // Fall through to passthrough fallback below
    } finally {
      loaded.cleanup();
    }
  }

  if (
    DIRECT_PASSTHROUGH_MIME.has(file.type) &&
    file.size > 0 &&
    file.size <= MAX_PASSTHROUGH_BYTES
  ) {
    const previewUrl = await readFileAsDataUrl(file);
    if (previewUrl) {
      return {
        id: makePhotoId(),
        file,
        previewUrl,
        title: cleanTitle,
        aspect: loaded ? loaded.width / loaded.height : 0.8,
      };
    }
  }

  return null;
}
