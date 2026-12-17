/** Pictures picked for a note that does not exist yet: shown from the file until it is stored. */
const urls = new Map<string, string>();

export const previewUrl = (id: string): string | null => urls.get(id) ?? null;

export function stagePreview(id: string, file: File): void {
  urls.set(id, URL.createObjectURL(file));
}

export function dropPreview(id: string): void {
  const url = urls.get(id);
  if (url) URL.revokeObjectURL(url);
  urls.delete(id);
}
