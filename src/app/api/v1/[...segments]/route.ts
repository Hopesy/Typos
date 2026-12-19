import { handleApi } from '@/lib/api/handler';
import { endpoints } from '@/lib/api/resources';

async function route(request: Request, context: { params: Promise<{ segments: string[] }> }) {
  const { segments } = await context.params;
  return handleApi(request, segments, endpoints);
}

export { route as GET, route as POST, route as PUT, route as DELETE };
