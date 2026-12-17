import { IMAGE_INPUT_MIMES } from '@cache/core';

/** The system file dialog, pictures only. Never settles when it is closed without a choice. */
export function pickImages(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = IMAGE_INPUT_MIMES.join(',');
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}
