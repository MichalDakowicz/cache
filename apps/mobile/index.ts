import './src/polyfills';
import './src/boot';
import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';
import { App } from './src/App';
import { ShareRoot } from './src/features/share/ShareRoot';

registerRootComponent(App);
// the share window's surface (modules/share-in)
AppRegistry.registerComponent('share', () => ShareRoot);
