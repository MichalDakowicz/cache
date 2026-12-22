import { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { isOpen } from '../lock/lockStore';

/** Android's Back goes up one level; the last handler mounted answers first. */
export function useSecretsBack(up: () => void): void {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isOpen()) return false;
      up();
      return true;
    });
    return () => sub.remove();
  }, [up]);
}
