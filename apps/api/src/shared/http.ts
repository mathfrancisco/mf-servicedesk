import { z } from 'zod';
import { validationError } from './errors.js';

export const maxInt32 = 2_147_483_647;
const maxPage = 1_000_000;

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw validationError();
  return result.data;
}

export const idSchema = z.string().regex(/^[1-9]\d*$/).transform(Number).refine((value) => value <= maxInt32);

export const searchText = (max: number) => z.string().trim().max(max).transform((value) => value || undefined);

export const paginationShape = {
  page: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().min(1).max(maxPage)).default(1),
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().min(1).max(100)).default(20),
};

export function paginated<T>(items: T[], total: number, { page, limit }: { page: number; limit: number }) {
  return { data: items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
