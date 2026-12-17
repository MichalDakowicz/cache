import { beforeEach, describe, expect, it, vi } from 'vitest';

const { toast, openSettings, permission } = vi.hoisted(() => ({
  toast: vi.fn(),
  openSettings: vi.fn(),
  permission: vi.fn(),
}));
vi.mock('../../ui/Toast', () => ({ toast }));
vi.mock('react-native', () => ({ Linking: { openSettings } }));
vi.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: permission,
  launchCameraAsync: vi.fn(),
}));
vi.mock('../../native/readFile', () => ({ fileSize: () => 0 }));

import * as ImagePicker from 'expo-image-picker';
import { takePhoto } from './pickImages';

describe('a refused camera', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tells the owner, with a way to the phone settings, and takes no photo', async () => {
    permission.mockResolvedValue({ granted: false });
    expect(await takePhoto()).toEqual([]);
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("Cache can't use the camera", {
      action: { label: 'Open settings', run: expect.any(Function) },
    });
    toast.mock.calls[0]?.[1].action.run();
    expect(openSettings).toHaveBeenCalledOnce();
  });

  it('stays quiet when the camera is allowed', async () => {
    permission.mockResolvedValue({ granted: true });
    vi.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({ canceled: true, assets: null });
    expect(await takePhoto()).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
  });
});
