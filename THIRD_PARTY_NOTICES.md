# Third-party notices

## EFF Large Wordlist for Passphrases

Used for generated passphrases in `packages/core/src/secrets/wordlist.ts`.

- Source: EFF Large Wordlist for Passphrases, Electronic Frontier Foundation
- Licence: CC BY 3.0 US, https://creativecommons.org/licenses/by/3.0/us/
- Link: https://www.eff.org/dice

The words are unchanged; only the dice numbers were dropped.

## Geist and Geist Mono

SIL Open Font License 1.1, see `design/fonts/OFL.txt`. The static TTFs the Android app bundles (`design/fonts/static/`, Geist v1.9.2 from https://github.com/vercel/geist-font) carry the same licence, see `design/fonts/static/OFL.txt`.

## jsQR

Reads the QR code in a pasted or dropped screenshot of a site's setup key, in the browser only (`apps/web/src/features/vault/readQr.ts`), and the server QR the Android camera sees, on the phone (`apps/mobile/src/features/connect/`). It replaces Google ML Kit, which the app does not contain.

- Source: jsQR, Cosmo Wolfe, https://github.com/cozmo/jsQR
- Licence: Apache License 2.0, full text in `licenses/jsQR-LICENSE.txt`

## jpeg-js

Decodes the camera's JPEG frames to pixels for jsQR in the Android app, on the phone only (`apps/mobile/src/features/connect/qrFrame.ts`).

- Source: jpeg-js, Eugene Ware, https://github.com/eugeneware/jpeg-js
- Licence: BSD 3-Clause, full text in `licenses/jpeg-js-LICENSE.txt`. Its decoder derives from pdf.js (notmasteryet), Apache License 2.0, full text in `licenses/jsQR-LICENSE.txt`.

## qrcode-generator

Draws the QR code of the server address in Settings, in the browser only (`apps/web/src/features/settings/qrMatrix.ts`).

- Source: qrcode-generator, Kazuhiko Arase, https://github.com/kazuhikoarase/qrcode-generator
- Licence: MIT, full text in `licenses/qrcode-generator-LICENSE.txt`
