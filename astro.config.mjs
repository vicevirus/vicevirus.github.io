import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { BASE_PATH } from './src/server-constants';
import CoverImageDownloader from './src/integrations/cover-image-downloader';
import CustomIconDownloader from './src/integrations/custom-icon-downloader';
import FeaturedImageDownloader from './src/integrations/featured-image-downloader';
import PublicNotionCopier from './src/integrations/public-notion-copier';
// https://astro.build/config
export default defineConfig({
  site: 'https://vicevirus.github.io',
  base: BASE_PATH,
  compressHTML: true,
  integrations: [sitemap(), CoverImageDownloader(), CustomIconDownloader(), FeaturedImageDownloader(), PublicNotionCopier()]
});