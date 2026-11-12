import type { AskRequest } from './askRequest.ts';
import { HttpError, serverError, type Ctx } from './ctx.ts';
import { aboutIsKeptOut } from './keptOut.ts';

/** A question "about" a note or doc that is kept out of AI is refused before anything is read. */
export async function refuseKeptOut(ctx: Ctx, about: AskRequest['about']): Promise<void> {
  const kept = await aboutIsKeptOut(
    about,
    (table, id) =>
      ctx.db.from(table).select('id').eq('id', id).eq('ai_excluded', true).maybeSingle(),
    (code) => serverError(code),
  );
  if (kept) throw new HttpError(400, 'bad_request');
}
