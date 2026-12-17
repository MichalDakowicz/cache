import { requireNativeView } from 'expo';
import type { ComponentType, ReactNode } from 'react';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

export interface PastedImage {
  /** file:// copy in the app cache; the caller moves or deletes it. */
  uri: string;
  mimeType: string;
  size: number;
}

export interface PasteImageViewProps extends ViewProps {
  /** A single TextInput. */
  children: ReactNode;
  onImage: (event: NativeSyntheticEvent<PastedImage>) => void;
  onImageError?: (event: NativeSyntheticEvent<{ reason: 'too-large' | 'unreadable' }>) => void;
}

/** Android only: lets the wrapped TextInput accept images from the keyboard or clipboard. */
export const PasteImageView: ComponentType<PasteImageViewProps> = requireNativeView('PasteImage');
