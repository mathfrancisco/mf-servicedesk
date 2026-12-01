import { describe, expect, test } from 'vitest';
import { canTransition } from '../src/modules/tickets/ticket.transitions.js';
import { ticketStatuses } from '../src/modules/tickets/ticket.types.js';

describe('canTransition', () => {
  const allowed = new Set(['OPEN>IN_PROGRESS', 'IN_PROGRESS>OPEN', 'IN_PROGRESS>RESOLVED', 'RESOLVED>OPEN']);

  for (const from of ticketStatuses) {
    for (const to of ticketStatuses) {
      const expected = allowed.has(`${from}>${to}`);
      test(`${from} -> ${to} is ${expected ? 'allowed' : 'rejected'}`, () => {
        expect(canTransition(from, to)).toBe(expected);
      });
    }
  }
});
