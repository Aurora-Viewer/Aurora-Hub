import { toolLines } from '#lib/server/api/use.ts';
import type { PageServerLoad } from './$types';

// Open to everyone: it says what there is, and nothing that is on the hub.
export const load: PageServerLoad = () => ({ tools: toolLines() });
