import type { MetadataRoute } from 'next';
import { descriptionIn } from '@/content/site';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Blaize',
    short_name: 'Blaize',
    description: descriptionIn('en'),
    start_url: '/',
    display: 'browser',
    background_color: '#0E1C29',
    theme_color: '#0E1C29',
    icons: [192, 512].map((size) => ({
      src: `/web-app-manifest-${size}x${size}.png`,
      sizes: `${size}x${size}`,
      type: 'image/png',
    })),
  };
}
