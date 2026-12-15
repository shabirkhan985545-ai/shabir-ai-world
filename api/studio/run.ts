import type { ServerResponse } from 'http';
import { handleStudioRun, type ServerRequest } from '../../server/handlers';

export default async function handler(req: ServerRequest, res: ServerResponse): Promise<void> {
  await handleStudioRun(req, res);
}
