import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

// Every proof photo is centre-cropped to 4:3 and shrunk, so all photos in the PDF have the SAME size.
// (The PDF cell size is IMG_W x IMG_H in src/pdf/formHtml.ts - keep the ratio in sync.)
export const PROOF_W = 800;
export const PROOF_H = 600;
const PROOF_DIR = `${FileSystem.documentDirectory}proofs/`;

async function ensureDir(dir: string) {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
}

/** Asks the user for a photo (camera or gallery) and returns a stored, compressed 4:3 JPEG URI - or null if cancelled. */
export async function pickProofImage(source: 'camera' | 'gallery'): Promise<string | null> {
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission was denied. You can allow it in the phone settings.');
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  }
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  return prepareProofImage(a.uri, a.width, a.height);
}

export async function prepareProofImage(uri: string, w: number, h: number): Promise<string> {
  const target = PROOF_W / PROOF_H; // 4:3
  let cropW = w;
  let cropH = h;
  if (w / h > target) cropW = Math.round(h * target);
  else cropH = Math.round(w / target);
  const originX = Math.round((w - cropW) / 2);
  const originY = Math.round((h - cropH) / 2);

  const out = await ImageManipulator.manipulateAsync(
    uri,
    [{ crop: { originX, originY, width: cropW, height: cropH } }, { resize: { width: PROOF_W } }],
    { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG },
  );
  await ensureDir(PROOF_DIR);
  const dest = `${PROOF_DIR}proof-${Date.now()}-${Math.floor(Math.random() * 1e4)}.jpg`;
  await FileSystem.copyAsync({ from: out.uri, to: dest });
  await FileSystem.deleteAsync(out.uri, { idempotent: true });
  return dest;
}

export async function deleteImageFile(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    /* ignore */
  }
}

/** Reads a stored photo as a data URI for embedding inside the PDF HTML. */
export async function imageToDataUri(uri: string): Promise<string | null> {
  try {
    const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    return `data:image/jpeg;base64,${b64}`;
  } catch {
    return null; // file missing - the PDF just skips it
  }
}
