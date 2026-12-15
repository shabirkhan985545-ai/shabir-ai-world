import type { ServerResponse } from 'http';
import { handleContact, type ServerRequest } from '../server/handlers';

export default async function handler(req: ServerRequest, res: ServerResponse): Promise<void> {
  await handleContact(req, res);
}
