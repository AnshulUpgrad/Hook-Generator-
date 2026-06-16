import { Hook, HookProvider } from './provider.interface';
import { config } from '../config';
import { logger } from '../utils/logger';

export class ImageProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    logger.info(`ImageProvider: Searching for image suggestions on topic: "${topic}"`);
    const hooks: Hook[] = [];

    // 1. Try Pexels API (if configured)
    if (config.pexelsApiKey && config.pexelsApiKey !== 'your_pexels_api_key_here') {
      try {
        const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(topic)}&per_page=${limit}`;
        logger.info(`ImageProvider: Fetching from Pexels: ${url}`);
        const response = await fetch(url, {
          headers: { Authorization: config.pexelsApiKey }
        });

        if (response.ok) {
          const data = await response.json() as { photos?: any[] };
          if (data.photos && Array.isArray(data.photos) && data.photos.length > 0) {
            for (const photo of data.photos) {
              hooks.push({
                type: 'image',
                content: photo.alt || `Photo about ${topic} by ${photo.photographer}`,
                source: 'Pexels',
                url: photo.url,
                image_url: photo.src?.large || photo.src?.medium,
                author: photo.photographer,
                relevance_score: 0,
                engagement_score: 0,
                credibility_score: 0,
                metadata: {
                  photographer_url: photo.photographer_url,
                  avg_color: photo.avg_color
                }
              });
            }
            logger.info(`ImageProvider: Retrieved ${hooks.length} images from Pexels`);
            return hooks.slice(0, limit);
          }
        } else {
          logger.warn(`ImageProvider: Pexels API returned status ${response.status}`);
        }
      } catch (err) {
        logger.error('ImageProvider: Error querying Pexels API, falling back', err);
      }
    }

    // 2. Fallback to Wikimedia Commons API (Keyless)
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(topic)}&gsrnamespace=6&gsrlimit=${limit}&prop=imageinfo&iiprop=url&format=json&origin=*`;
      logger.info(`ImageProvider: Fetching from Wikimedia Commons: ${url}`);
      
      const response = await fetch(url, {
        headers: { 'User-Agent': 'HookRetrievalAPI/1.0 (contact: support@example.com)' }
      });

      if (response.ok) {
        const data = await response.json() as { query?: { pages?: Record<string, any> } };
        const pages = data.query?.pages || {};
        
        for (const key of Object.keys(pages)) {
          const page = pages[key];
          if (page.imageinfo && page.imageinfo[0]) {
            const info = page.imageinfo[0];
            // Format nice human-readable title
            const rawTitle = page.title.replace(/^File:/i, '');
            const titleWithoutExt = rawTitle.substring(0, rawTitle.lastIndexOf('.')) || rawTitle;
            const cleanTitle = decodeURIComponent(titleWithoutExt).replace(/_/g, ' ');

            hooks.push({
              type: 'image',
              content: `Image suggestion: ${cleanTitle}`,
              source: 'Wikimedia Commons',
              url: info.descriptionurl,
              image_url: info.url,
              author: 'Public Domain / Creative Commons contributor',
              relevance_score: 0,
              engagement_score: 0,
              credibility_score: 0,
              metadata: { pageid: page.pageid }
            });
          }
        }
        logger.info(`ImageProvider: Retrieved ${hooks.length} images from Wikimedia Commons`);
      } else {
        logger.warn(`ImageProvider: Wikimedia Commons returned status ${response.status}`);
      }
    } catch (err) {
      logger.error('ImageProvider: Error querying Wikimedia Commons API fallback', err);
    }

    return hooks.slice(0, limit);
  }
}
