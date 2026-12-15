import type { ServerResponse } from 'http';
import { handleHealth, type ServerRequest } from '../server/handlers';

export default async function handler(req: ServerRequest, res: ServerResponse): Promise<void> {
  await handleHealth(req, res);
}
