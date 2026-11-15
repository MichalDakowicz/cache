/** A fake `ai_chats` / `ai_turns` backend with hooks to interleave other work with a request. */
export interface FakeDb {
  chats: { id: string; [k: string]: unknown }[];
  turns: { id: string; chat_id: string; position: number; [k: string]: unknown }[];
  failNext: { code: string; message: string; status?: number } | null;
  /** The server cannot be reached: every request fails like a network error. */
  down: boolean;
  requests: number;
  onUpsert?: () => void;
  onUpdate?: () => void;
}

export const newDb = (): FakeDb => ({
  chats: [],
  turns: [],
  failNext: null,
  down: false,
  requests: 0,
});

const fail = (message: string, code = '', status = 0) => ({
  data: null,
  error: { code, message },
  status,
});

export function fakeClient(get: () => FakeDb) {
  const gate = (): ReturnType<typeof fail> | null => {
    const db = get();
    db.requests += 1;
    return db.down ? fail('down') : null;
  };
  return {
    from: (table: string) => ({
      select: () => ({
        eq: async (_c: string, id: string) =>
          gate() ?? {
            data: get()
              .turns.filter((t) => t.chat_id === id)
              .map((t) => ({ id: t.id, position: t.position })),
            error: null,
            table,
          },
      }),
      upsert: async (row: { id: string }) => {
        const down = gate();
        if (down) return down;
        const db = get();
        if (!db.chats.some((c) => c.id === row.id)) db.chats.push(row);
        db.onUpsert?.();
        return { data: null, error: null };
      },
      insert: async (row: { id: string; chat_id: string; position: number }) => {
        const down = gate();
        if (down) return down;
        const db = get();
        if (db.failNext) {
          const { code, message, status } = db.failNext;
          db.failNext = null;
          return fail(message, code, status);
        }
        if (db.turns.some((t) => t.chat_id === row.chat_id && t.position === row.position)) {
          return fail('dup', '23505', 409);
        }
        db.turns.push(row);
        return { data: null, error: null };
      },
      update: (cols: Record<string, unknown>) => ({
        eq: (_c: string, id: string) => ({
          eq: async (_c2: string, chat: string) => {
            const down = gate();
            if (down) return down;
            const db = get();
            db.onUpdate?.();
            const row = db.turns.find((t) => t.id === id && t.chat_id === chat);
            if (row) Object.assign(row, cols);
            return { data: null, error: null };
          },
        }),
      }),
      delete: () => ({
        eq: async (_c: string, id: string) => {
          const down = gate();
          if (down) return down;
          const db = get();
          db.chats = db.chats.filter((c) => c.id !== id);
          return { data: null, error: null };
        },
      }),
    }),
  };
}
