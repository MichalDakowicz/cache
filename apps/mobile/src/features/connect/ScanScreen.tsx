import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { clearCameraFrames } from '../../native/cacheDir';
import { FALLBACK_SIZE, pickPictureSize } from '../../lib/pictureSize';
import { useInsets } from '../../ui/insets';
import { addressFromQr } from '../../lib/serverQr';
import { space } from '../../theme/theme';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import { useQrScan } from './useQrScan';

interface Props {
  onAddress: (address: string) => void;
  onBack: () => void;
}

const CORNER = {
  position: 'absolute',
  width: 40,
  height: 40,
  borderColor: '#ece9e4',
  borderWidth: 3,
  opacity: 0.85,
} as const;

/** Board 02: the camera stays dark in both themes. Only a web address in a QR code counts. */
export function ScanScreen({ onAddress, onBack }: Props) {
  const insets = useInsets();
  const [permission, ask] = useCameraPermissions();
  const done = useRef(false);
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [pictureSize, setPictureSize] = useState(FALLBACK_SIZE);

  // no frame outlives the screen
  useEffect(() => clearCameraFrames, []);

  const cameraReady = () => {
    void (camera.current?.getAvailablePictureSizesAsync() ?? Promise.resolve([]))
      .catch(() => [] as string[])
      .then((sizes) => {
        setPictureSize(pickPictureSize(sizes));
        setReady(true);
      });
  };

  useQrScan(camera, ready, (text) => {
    const address = addressFromQr(text);
    if (!address || done.current) return false;
    done.current = true;
    onAddress(address);
    return true;
  });

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void ask();
    // a refusal leaves nothing to scan with: back to typing the address
    if (permission && !permission.granted && !permission.canAskAgain) onBack();
  }, [permission, ask, onBack]);

  return (
    <View style={styles.root}>
      {permission?.granted ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          mute
          animateShutter={false}
          pictureSize={pictureSize}
          onCameraReady={cameraReady}
        />
      ) : null}
      <View style={styles.frame} pointerEvents="none">
        <View
          style={[
            CORNER,
            { left: 0, top: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 14 },
          ]}
        />
        <View
          style={[
            CORNER,
            {
              right: 0,
              top: 0,
              borderLeftWidth: 0,
              borderBottomWidth: 0,
              borderTopRightRadius: 14,
            },
          ]}
        />
        <View
          style={[
            CORNER,
            {
              left: 0,
              bottom: 0,
              borderRightWidth: 0,
              borderTopWidth: 0,
              borderBottomLeftRadius: 14,
            },
          ]}
        />
        <View
          style={[
            CORNER,
            {
              right: 0,
              bottom: 0,
              borderLeftWidth: 0,
              borderTopWidth: 0,
              borderBottomRightRadius: 14,
            },
          ]}
        />
      </View>
      <Txt size={13.5} lh={1.5} align="center" style={styles.hint}>
        Scan the code from Settings → Show QR on your computer.
      </Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        style={[styles.back, { top: insets.top + space.s2 }]}
      >
        <Icon name="back" color="#ece9e4" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0c' },
  frame: {
    position: 'absolute',
    left: '50%',
    top: '34%',
    width: 240,
    height: 240,
    marginLeft: -120,
  },
  hint: { position: 'absolute', left: 48, right: 48, top: '66%', color: '#bebab3' },
  back: {
    position: 'absolute',
    left: space.s2,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
