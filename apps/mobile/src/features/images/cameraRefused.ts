import { Linking } from 'react-native';
import { toast } from '../../ui/Toast';

/** The camera permission was refused: say so, with the one way out. */
export const cameraRefused = (): void =>
  toast("Cache can't use the camera", {
    action: { label: 'Open settings', run: () => void Linking.openSettings() },
  });
