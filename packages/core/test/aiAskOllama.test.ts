import { describe, expect, it } from 'vitest';
import {
  PullProgress,
  chatInfo,
  isNotFound,
  parseChatLine,
  parsePullLine,
  thinkOption,
} from '../../../supabase/functions/ai/chatLine';
import * as lib from '../../../supabase/functions/ai/lib';
import { readLines } from '../../../supabase/functions/ai/ndjson';

const chatModelInfo = (name: string, size: number, show: unknown) =>
  chatInfo(lib.classifyModel(name, size, show), show);

describe('ollama lines', () => {
  it('reads thinking, content, done and error lines', () => {
    expect(
      parseChatLine('{"message":{"role":"assistant","content":"hi","thinking":""},"done":false}'),
    ).toEqual({
      token: 'hi',
      done: false,
    });
    expect(parseChatLine('{"message":{"thinking":"hm"},"done":false}')).toEqual({
      think: 'hm',
      done: false,
    });
    expect(parseChatLine('{"message":{"content":""},"done":true}')).toEqual({ done: true });
    expect(parseChatLine('{"error":"model \'x\' not found"}')).toEqual({
      error: "model 'x' not found",
      done: true,
    });
    expect(parseChatLine('nope')).toBeNull();
    expect(parseChatLine('[1]')).toBeNull();
  });

  it('maps think to what Ollama accepts for the model', () => {
    expect(thinkOption('high', 'gemma4', false)).toBeUndefined();
    expect(thinkOption('off', 'qwen3:8b', true)).toBe(false);
    expect(thinkOption('low', 'qwen3:8b', true)).toBe(true);
    expect(thinkOption('low', 'gpt-oss:20b', true)).toBe('low');
  });

  it('splits an NDJSON body into lines across chunk borders', async () => {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('{"a":1}\n{"b"'));
        c.enqueue(enc.encode(':"é"}\n\n{"c":3}'));
        c.close();
      },
    });
    const lines: string[] = [];
    for await (const l of readLines(body)) lines.push(l);
    expect(lines).toEqual(['{"a":1}', '{"b":"é"}', '{"c":3}']);
  });

  it('reports pull progress over all layers, never going down or reaching 100 early', () => {
    const p = new PullProgress();
    const upd = (l: string) => p.update(parsePullLine(l)!);
    expect(upd('{"status":"pulling manifest"}')).toBe(0);
    expect(upd('{"status":"pulling a","digest":"a","total":100,"completed":50}')).toBe(50);
    expect(upd('{"status":"pulling a","digest":"a","total":100,"completed":100}')).toBe(99);
    expect(upd('{"status":"pulling b","digest":"b","total":100,"completed":10}')).toBe(99);
    expect(parsePullLine('{"status":"success"}')).toEqual({ success: true });
    expect(parsePullLine('{"error":"pull model manifest: file does not exist"}')).toEqual({
      error: 'pull model manifest: file does not exist',
    });
    expect(isNotFound('pull model manifest: file does not exist')).toBe(true);
    expect(isNotFound('disk full')).toBe(false);
  });
});

describe('chatModelInfo', () => {
  const show = (caps: string[], extra: Record<string, unknown> = {}) => ({
    capabilities: caps,
    model_info: { 'general.architecture': 'qwen3', 'qwen3.context_length': 40960, ...extra },
  });

  it('describes a chat model with its thinking ability and context', () => {
    expect(chatModelInfo('qwen3:8b', 5, show(['completion', 'thinking']))).toEqual({
      name: 'qwen3:8b',
      sizeBytes: 5,
      contextLength: 40960,
      thinking: true,
      tools: false,
    });
    expect(chatModelInfo('m', 5, { capabilities: ['completion'] })).toEqual({
      name: 'm',
      sizeBytes: 5,
      contextLength: null,
      thinking: false,
      tools: false,
    });
  });

  it('leaves embedders and unknown models out', () => {
    expect(chatModelInfo('e', 1, show(['embedding']))).toBeNull();
    expect(chatModelInfo('x', 1, null)).toBeNull();
  });
});
