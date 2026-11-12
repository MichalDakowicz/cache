import type { ChatModelInfo, ContextK } from '@cache/core';
import type { ChatSettings } from './chatSettings';

const BASE: ContextK[] = [4, 8, 16, 32];
const TOKENS_128K = 131072;

/** 4k to 32k within what the model holds; 128k only for a model that holds it. */
export function contextOptions(info: ChatModelInfo | undefined): ContextK[] {
  const limit = info?.contextLength ?? null;
  const fits = limit === null ? BASE : BASE.filter((k) => k * 1024 <= limit);
  const options: ContextK[] = fits.length ? fits : [4];
  return limit !== null && limit >= TOKENS_128K ? [...options, 128] : options;
}

/** The largest allowed size that does not exceed the asked one. */
export function clampContext(k: ContextK, info: ChatModelInfo | undefined): ContextK {
  const options = contextOptions(info);
  const fitting = options.filter((o) => o <= k);
  return fitting[fitting.length - 1] ?? options[0] ?? 4;
}

/** Choosing a model keeps the chat's context and reasoning where the model allows them. */
export function selectModel(
  value: ChatSettings,
  name: string,
  models: ChatModelInfo[],
): ChatSettings {
  const info = models.find((m) => m.name === name);
  return {
    model: name,
    contextK: clampContext(value.contextK, info),
    think: info?.thinking ? value.think : 'off',
    web: value.web,
    tools: value.tools,
  };
}

export function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return `${Math.round(bytes / 1e6)} MB`;
}

export interface ModelRow {
  name: string;
  thinking: boolean;
  detail: string;
}

const detailOf = (m: ChatModelInfo): string =>
  m.contextLength === null
    ? formatSize(m.sizeBytes)
    : `${formatSize(m.sizeBytes)} · up to ${Math.floor(m.contextLength / 1024)}k`;

/** Every installed chat model; until the list arrives, only the one in use. */
export function modelRows(models: ChatModelInfo[], selected: string): ModelRow[] {
  if (!models.length) return [{ name: selected, thinking: false, detail: '' }];
  return models.map((m) => ({ name: m.name, thinking: m.thinking, detail: detailOf(m) }));
}
