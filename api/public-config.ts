import type { ServerResponse } from 'http';
import { handlePublicConfig, type ServerRequest } from '../server/handlers';

export default async function handler(req: ServerRequest, res: ServerResponse): Promise<void> {
  await handlePublicConfig(req, res);
}
