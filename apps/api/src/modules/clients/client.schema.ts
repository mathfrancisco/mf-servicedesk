import { z } from 'zod';
import { paginationShape, searchText } from '../../shared/http.js';

const name = z.string().trim().min(3).max(120);
const optionalText = (max: number, isValid: (value: string) => boolean = () => true) =>
  z.string().trim().max(max)
    .refine((value) => value === '' || isValid(value))
    .transform((value) => value || null)
    .nullable();
const email = optionalText(254, (value) => z.email().safeParse(value).success);

export const createClientSchema = z.strictObject({
  name,
  company: optionalText(150).optional(),
  email: email.optional(),
  phone: optionalText(20).optional(),
});

export const updateClientSchema = z.strictObject({
  name: name.optional(),
  company: optionalText(150).optional(),
  email: email.optional(),
  phone: optionalText(20).optional(),
  active: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

export const listClientsSchema = z.strictObject({
  ...paginationShape,
  search: searchText(120).optional(),
  active: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
});
