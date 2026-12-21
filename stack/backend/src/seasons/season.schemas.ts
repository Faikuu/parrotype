import { z } from 'zod';
import { pageQuerySchema } from '../common/pagination';

/** The boards a season can rank: the ranked modes with a fixed sub-option (daily dates are not a season board). */
const BOARD_MODE2: Record<'time' | 'words' | 'quote' | 'pangram', readonly string[]> = {
  time: ['15', '30', '60', '120'],
  words: ['10', '25', '50', '100'],
  quote: ['short', 'medium', 'long', 'any'],
  pangram: ['1', '3', '5'],
};

const board = z.object({
  mode: z.enum(['time', 'words', 'quote', 'pangram']),
  mode2: z.string(),
  language: z.enum(['en', 'pl', 'de', 'es']),
});

/** mode2 must be one of the sub-options of its mode. */
function checkBoard(v: { mode?: keyof typeof BOARD_MODE2; mode2?: string }, ctx: z.RefinementCtx): void {
  if (!v.mode || v.mode2 === undefined) return;
  if (!BOARD_MODE2[v.mode].includes(v.mode2)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['mode2'], message: `mode2 must be one of ${BOARD_MODE2[v.mode].join(', ')} for ${v.mode}` });
  }
}

const isoDate = z.string().datetime({ offset: true }).transform((s) => new Date(s));

export const seasonCreateSchema = board
  .extend({
    name: z.string().trim().min(1).max(80),
    startsAt: isoDate,
    endsAt: isoDate.nullable().optional(),
  })
  .superRefine(checkBoard)
  .refine((v) => !v.endsAt || v.endsAt > v.startsAt, { message: 'endsAt must be after startsAt', path: ['endsAt'] });

/** A scheduled season's name, window and board. The slug is fixed at creation and is not accepted here. */
export const seasonUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    mode: z.enum(['time', 'words', 'quote', 'pangram']).optional(),
    mode2: z.string().optional(),
    language: z.enum(['en', 'pl', 'de', 'es']).optional(),
    startsAt: isoDate.optional(),
    endsAt: isoDate.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to change' })
  .superRefine((v, ctx) => {
    if ((v.mode === undefined) !== (v.mode2 === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['mode2'], message: 'Give mode and mode2 together' });
    }
    checkBoard(v, ctx);
  });

export const seasonListQuerySchema = pageQuerySchema;

export type SeasonCreateInput = z.infer<typeof seasonCreateSchema>;
export type SeasonUpdateInput = z.infer<typeof seasonUpdateSchema>;
