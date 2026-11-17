const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const root = path.resolve(__dirname, '../..');
const config = getDefaultConfig(__dirname);

// Workspace packages are TS source one level up; hoisted deps live in the root
// node_modules and in packages/*/node_modules (e.g. @noble/hashes).
config.watchFolders = [root];
config.resolver.nodeModulesPaths = [
  path.join(__dirname, 'node_modules'),
  path.join(root, 'node_modules'),
  path.join(root, 'packages/crypto/node_modules'),
  path.join(root, 'packages/core/node_modules'),
];
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
