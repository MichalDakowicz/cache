import { qrShape, type QrShape } from './qrSvg';

/** The encoder is its own chunk: it loads when the popover first opens, never with Settings. */
export async function buildQr(text: string): Promise<QrShape> {
  const { default: qrcode } = await import('qrcode-generator');
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  return qrShape(code.getModuleCount(), (r, c) => code.isDark(r, c));
}
