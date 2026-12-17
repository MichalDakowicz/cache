import * as ImagePicker from 'expo-image-picker';
import { fileSize } from '../../native/readFile';
import { cameraRefused } from './cameraRefused';
import { whilePicking } from './pickState';
import type { PickedImage } from './types';

const fromAsset = (a: ImagePicker.ImagePickerAsset): PickedImage => ({
  uri: a.uri,
  mimeType: a.mimeType ?? '',
  size: a.fileSize ?? fileSize(a.uri),
  name: a.fileName ?? null,
  width: a.width,
  height: a.height,
});

const fromResult = (r: ImagePicker.ImagePickerResult | null): PickedImage[] =>
  r && !r.canceled ? r.assets.map(fromAsset) : [];

/** The system gallery picker, several pictures at once, in the order they were chosen. */
export const pickFromGallery = (): Promise<PickedImage[]> =>
  whilePicking(async () =>
    fromResult(
      await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 0,
        quality: 1,
        exif: false,
      }),
    ),
  );

/** One photo from the camera; nothing when the shot is cancelled or the camera permission is refused (which says so). */
export const takePhoto = (): Promise<PickedImage[]> =>
  whilePicking(async () => {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) {
      cameraRefused();
      return [];
    }
    return fromResult(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 }));
  });

/**
 * What the picker returned to an activity Android had killed meanwhile; call it when the app
 * starts. Nothing when no pick was open.
 */
export async function takePendingPicks(): Promise<PickedImage[]> {
  const pending = await ImagePicker.getPendingResultAsync();
  return pending && 'assets' in pending ? fromResult(pending) : [];
}
