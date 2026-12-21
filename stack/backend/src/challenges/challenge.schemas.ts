import { z } from 'zod';
import { languageSchema } from '../common/domain';

/**
 * What a creator may send. There is no text field: the server builds every challenge text (2.6). `.strict()`
 * refuses any extra field, including a text field, with 400.
 */
export const challengeCreateSchema = z
  .object({
    mode: z.enum(['time', 'words', 'quote', 'daily', 'code']),
    mode2: z.string().min(1).max(16).optional(),
    language: languageSchema,
    codeLanguage: z.enum(['js', 'py', 'rs', 'go']).optional(),
    scoreToBeat: z.number().min(0).max(350).optional(),
    expiresInDays: z.number().int().min(1).max(30).optional(),
  })
  .strict();

export type ChallengeCreateInput = z.infer<typeof challengeCreateSchema>;
