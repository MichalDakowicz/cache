/** Hands text to the browser as a file with this name; nothing is sent anywhere. */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  // the download needs the address for a moment after the click
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
