import { logger } from '../utils/logger';

export interface WikipediaSummary {
  title: string;
  extract: string;
  url: string;
}

export class WikipediaProvider {
  /**
   * Search Wikipedia for a query and return text extracts from the top matching pages.
   */
  async getSummaries(queries: string[], limit: number = 3): Promise<WikipediaSummary[]> {
    const searchQueries = queries;


    const allSummaries: WikipediaSummary[] = [];
    const seenTitles = new Set<string>();

    for (const query of searchQueries) {
      if (allSummaries.length >= limit * 2) break; // Fetch a few more than limit to ensure diversity

      try {
        const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json&origin=*`;
        logger.info(`WikipediaProvider: Searching Wikipedia for "${query}"`);
        
        const searchResponse = await fetch(searchUrl, {
          headers: { 'User-Agent': 'HookRetrievalAPI/1.0 (contact: support@example.com)' }
        });

        if (!searchResponse.ok) {
          logger.warn(`WikipediaProvider: Search returned status ${searchResponse.status}`);
          continue;
        }

        const searchData = await searchResponse.json() as { query?: { search?: any[] } };
        const results = searchData.query?.search || [];

        if (results.length === 0) continue;

        // Extract titles that we haven't processed yet
        const titlesToFetch: string[] = [];
        for (const item of results) {
          if (!seenTitles.has(item.title)) {
            seenTitles.add(item.title);
            titlesToFetch.push(item.title);
          }
        }

        if (titlesToFetch.length === 0) continue;

        // Fetch extracts for all these titles in a single API call
        const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro&explaintext&titles=${encodeURIComponent(titlesToFetch.join('|'))}&format=json&origin=*`;
        logger.info(`WikipediaProvider: Fetching extracts for: ${titlesToFetch.join(', ')}`);

        const extractResponse = await fetch(extractUrl, {
          headers: { 'User-Agent': 'HookRetrievalAPI/1.0 (contact: support@example.com)' }
        });

        if (!extractResponse.ok) {
          logger.warn(`WikipediaProvider: Extracts fetch returned status ${extractResponse.status}`);
          continue;
        }

        const extractData = await extractResponse.json() as { query?: { pages?: Record<string, any> } };
        const pages = extractData.query?.pages || {};

        for (const key of Object.keys(pages)) {
          const page = pages[key];
          if (page.extract && page.extract.trim().length > 50) {
            allSummaries.push({
              title: page.title,
              extract: page.extract.trim(),
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
            });
          }
        }
      } catch (err) {
        logger.error(`WikipediaProvider: Error querying Wikipedia for "${query}"`, err);
      }
    }

    // De-duplicate and return
    return allSummaries.slice(0, limit * 2);
  }
}
