import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../lib/firebase';

export interface PreparedUpload {
  blob: Blob;
  base64Data: string;
  mimeType: string;
  previewUrl: string;
  isPdf: boolean;
  fileName: string;
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      if (idx === -1) {
        reject(new Error('Failed to encode file.'));
        return;
      }
      resolve(result.slice(idx + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = src;
  });
}

/**
 * Compresses receipt images client-side on an HTMLCanvasElement (max 1400px wide, JPEG 0.8)
 * or passes through PDF invoices up to 5MB.
 */
export async function prepareReceiptFile(file: File): Promise<PreparedUpload> {
  if (file.type === 'application/pdf') {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('PDF invoices must be 5 MB or smaller.');
    }
    const base64Data = await readBlobAsBase64(file);
    const previewUrl = URL.createObjectURL(file);
    return {
      blob: file,
      base64Data,
      mimeType: 'application/pdf',
      previewUrl,
      isPdf: true,
      fileName: file.name || 'invoice.pdf',
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image (JPEG, PNG, WebP) or PDF invoice.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const maxWidth = 1400;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image compression.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const compressedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Canvas JPEG compression failed.'));
        },
        'image/jpeg',
        0.8
      );
    });

    const base64Data = await readBlobAsBase64(compressedBlob);
    const previewUrl = URL.createObjectURL(compressedBlob);

    return {
      blob: compressedBlob,
      base64Data,
      mimeType: 'image/jpeg',
      previewUrl,
      isPdf: false,
      fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadReceiptToStorage(params: {
  uid: string;
  receiptId: string;
  blob: Blob;
  mimeType: string;
}): Promise<{ imageUrl: string; storagePath: string }> {
  const ext = params.mimeType === 'application/pdf' ? 'pdf' : 'jpg';
  const storagePath = `receipts/${params.uid}/${params.receiptId}.${ext}`;
  const storageRef = ref(storage, storagePath);

  try {
    await uploadBytes(storageRef, params.blob, {
      contentType: params.mimeType,
      customMetadata: {
        uid: params.uid,
        receiptId: params.receiptId,
      },
    });
    const imageUrl = await getDownloadURL(storageRef);
    return { imageUrl, storagePath };
  } catch (err) {
    console.warn('Firebase Storage upload skipped or unavailable:', err);
    return { imageUrl: '', storagePath: '' };
  }
}

export async function deleteReceiptFromStorage(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    console.warn('Storage delete ignored:', err);
  }
}
