import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { computeCentreCrop, PROOF_H, PROOF_W, SIGNATURE_MAX_W } from './imageMath';

export { computeCentreCrop, PROOF_H, PROOF_W, SIGNATURE_MAX_W };

export function proofsDir(): string {
  const base = FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
  return `${base}proofs/`;
}

export function signaturesDir(): string {
  const base = FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
  return `${base}signatures/`;
}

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
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  } else {
    if (Platform.OS === 'ios') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new Error('Photos permission was denied. You can allow it in the phone settings.');
    }
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  }
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  return prepareProofImage(a.uri);
}

/**
 * Recovers an Android ImagePicker photo if the OS killed MainActivity while the camera was open.
 */
export async function recoverPendingProofImage(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const pending = await ImagePicker.getPendingResultAsync();
    if (!pending) return null;
    if ('canceled' in pending && !pending.canceled && pending.assets?.length) {
      return await prepareProofImage(pending.assets[0].uri);
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Uses the modern contextual ImageManipulator API with maxWidth/maxHeight downsampling first so:
 * 1. 48-108MP Android camera photos never trigger OOM.
 * 2. Crop dimensions are read from the ACTUAL EXIF-oriented decoded bitmap (zero ImageInvalidCropException).
 */
export async function prepareProofImage(uri: string): Promise<string> {
  // Step 1: decode & downsample safely to get the exact EXIF-applied bitmap dimensions
  const probeCtx = ImageManipulator.manipulate(uri, { maxWidth: 2400, maxHeight: 2400 });
  const probe = await probeCtx.renderAsync();
  try {
    const crop = computeCentreCrop(probe.width, probe.height, PROOF_W / PROOF_H);

    // Step 2: centre-crop to 4:3 and resize to PROOF_W x PROOF_H directly on the decoded bitmap ref
    const ctx = ImageManipulator.manipulate(probe);
    ctx.crop(crop);
    ctx.resize({ width: PROOF_W });
    const rendered = await ctx.renderAsync();
    try {
      const out = await rendered.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });

      const dir = proofsDir();
      await ensureDir(dir);
      const dest = `${dir}proof-${Date.now()}-${Math.floor(Math.random() * 1e5)}.jpg`;
      await FileSystem.copyAsync({ from: out.uri, to: dest });
      await FileSystem.deleteAsync(out.uri, { idempotent: true });
      return dest;
    } finally {
      rendered.release();
      ctx.release();
    }
  } finally {
    probe.release();
    probeCtx.release();
  }
}

/**
 * Photographs or picks a supervisor's signature written on paper.
 * Uses native interactive crop (4:1 landscape ratio) so the intern can tightly frame just the signature.
 */
export async function pickSignatureImage(source: 'camera' | 'gallery'): Promise<string | null> {
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission was denied. You can allow it in the phone settings.');
    result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 1],
      quality: 0.9,
    });
  } else {
    if (Platform.OS === 'ios') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new Error('Photos permission was denied. You can allow it in the phone settings.');
    }
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 1],
      quality: 0.9,
    });
  }
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];

  const probeCtx = ImageManipulator.manipulate(a.uri, { maxWidth: 1600, maxHeight: 1600 });
  const probe = await probeCtx.renderAsync();
  try {
    const ctx = ImageManipulator.manipulate(probe);
    if (probe.width > SIGNATURE_MAX_W) ctx.resize({ width: SIGNATURE_MAX_W });
    const rendered = await ctx.renderAsync();
    try {
      const out = await rendered.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });

      const dir = signaturesDir();
      await ensureDir(dir);
      const dest = `${dir}sig-${Date.now()}.jpg`;
      await FileSystem.copyAsync({ from: out.uri, to: dest });
      await FileSystem.deleteAsync(out.uri, { idempotent: true });
      return dest;
    } finally {
      rendered.release();
      ctx.release();
    }
  } finally {
    probe.release();
    probeCtx.release();
  }
}

export async function deleteImageFile(uri: string): Promise<void> {
  if (!uri) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    /* ignore */
  }
}

/** Reads a stored photo as a data URI for embedding inside the PDF HTML. */
export async function imageToDataUri(uri: string): Promise<string | null> {
  if (!uri) return null;
  try {
    const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const mime = uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    return `data:${mime};base64,${b64}`;
  } catch {
    return null; // file missing - the PDF just skips it
  }
}
