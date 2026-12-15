import type { ServerResponse } from 'http';
import { handleStudioChat, type ServerRequest } from '../../server/handlers';

export default async function handler(req: ServerRequest, res: ServerResponse): Promise<void> {
  await handleStudioChat(req, res);
}
