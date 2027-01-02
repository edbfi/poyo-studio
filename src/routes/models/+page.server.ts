import { modelCatalogue } from '#lib/features/registry/catalogue.js';
import { VIDEO_REGISTRY } from '#lib/features/registry/video-registry.js';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = ({ url }) => {
  const query = url.searchParams.get('q') ?? '';
  return {
    registry: { verifiedAt: VIDEO_REGISTRY.verifiedAt },
    query,
    models: modelCatalogue(query)
  };
};
