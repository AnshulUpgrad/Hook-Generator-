import { Hook, HookProvider } from './provider.interface';
import { config } from '../config';
import { logger } from '../utils/logger';

// List of common words to filter out when generating keyword queries
const STOP_WORDS = new Set([
  'basics', 'basic', 'introduction', 'intro', 'of', 'the', 'and', 'in', 'to', 'for', 'on', 'with', 
  'a', 'an', 'at', 'by', 'from', 'about', 'under', 'over', 'between', 'significance', 'applications',
  'foundations', 'characteristics', 'classification', 'types', 'tools', 'tests', 'test', 'method', 'methods'
]);

// Mapping of topic keywords to valid API-Ninjas quotes categories
const NINJAS_CATEGORY_MAPPING: { keywords: string[]; categories: string[] }[] = [
  { keywords: ['psych', 'mind', 'mental', 'testing', 'behavior', 'intelligence', 'personality'], categories: ['intelligence', 'knowledge', 'learning', 'education'] },
  { keywords: ['business', 'work', 'manage', 'lead', 'organiz', 'company', 'employ'], categories: ['business', 'success', 'leadership', 'money'] },
  { keywords: ['school', 'educat', 'teach', 'learn', 'academic'], categories: ['education', 'learning', 'knowledge'] },
  { keywords: ['history', 'war', 'ancient', 'past', 'soldier', 'battle'], categories: ['history', 'courage'] },
  { keywords: ['art', 'paint', 'creativ', 'design', 'music', 'poem'], categories: ['art', 'design', 'imagination'] },
  { keywords: ['fail', 'mistake', 'strug', 'problem'], categories: ['failure', 'experience'] },
  { keywords: ['happy', 'joy', 'sad', 'feel', 'emotion'], categories: ['happiness', 'humor', 'life'] },
  { keywords: ['future', 'predict', 'tomorrow', 'progress'], categories: ['future', 'hope'] },
  { keywords: ['nature', 'environment', 'climate', 'green', 'science'], categories: ['environmental', 'change'] }
];

export class QuoteProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    logger.info(`QuoteProvider: Searching for verified quotes on topic: "${topic}"`);
    const hooks: Hook[] = [];

    // Determine target API-Ninjas categories based on topic mapping
    const targetCategories = new Set<string>();
    const normalizedTopic = topic.toLowerCase();
    
    for (const map of NINJAS_CATEGORY_MAPPING) {
      if (map.keywords.some(k => normalizedTopic.includes(k) || subtopics.some(s => s.toLowerCase().includes(k)))) {
        map.categories.forEach(c => targetCategories.add(c));
      }
    }

    // Default categories if no mappings match
    if (targetCategories.size === 0) {
      targetCategories.add('knowledge');
      targetCategories.add('inspirational');
      targetCategories.add('life');
    }

    const categoriesList = Array.from(targetCategories).slice(0, 3);
    logger.info(`QuoteProvider: Mapped topic to API-Ninjas categories: [${categoriesList.join(', ')}]`);

    // 1. Try API-Ninjas Quotes (if configured)
    if (config.apiNinjasApiKey && config.apiNinjasApiKey !== 'your_api_ninjas_api_key_here') {
      for (const category of categoriesList) {
        if (hooks.length >= limit) break;
        try {
          const url = `https://api.api-ninjas.com/v1/quotes?category=${encodeURIComponent(category)}&limit=${limit}`;
          logger.info(`QuoteProvider: Fetching from API-Ninjas for category "${category}": ${url}`);
          const response = await fetch(url, {
            headers: { 'X-Api-Key': config.apiNinjasApiKey }
          });

          if (response.ok) {
            const data = await response.json() as any[];
            if (Array.isArray(data) && data.length > 0) {
              for (const item of data) {
                if (!hooks.some(h => h.content === item.quote)) {
                  hooks.push({
                    type: 'quote',
                    content: item.quote,
                    author: item.author,
                    source: `API-Ninjas Quotes (${item.category || category})`,
                    relevance_score: 0,
                    engagement_score: 0,
                    credibility_score: 0,
                    metadata: { category: item.category || category }
                  });
                }
              }
            }
          }
        } catch (err) {
          logger.error(`QuoteProvider: Error querying API-Ninjas for category "${category}"`, err);
        }
      }

      if (hooks.length > 0) {
        logger.info(`QuoteProvider: Retrieved ${hooks.length} quotes from API-Ninjas`);
        return hooks.slice(0, limit);
      }
    }

    // 2. Fallback to Prayush Adhikari Quotes API (Keyword-based search)
    // Extract broad keywords from topic and subtopics
    const keywords: string[] = [];
    const allText = `${topic} ${subtopics.join(' ')}`;
    const words = allText.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/);
    
    for (const w of words) {
      if (w.length > 3 && !STOP_WORDS.has(w) && !keywords.includes(w)) {
        keywords.push(w);
      }
    }

    if (topic.toLowerCase().includes('psych')) {
      keywords.push('psychology', 'mind', 'learning', 'intelligence');
    }
    keywords.push('knowledge', 'science', 'truth');

    const uniqueKeywords = Array.from(new Set(keywords));
    logger.info(`QuoteProvider: Searching Prayush database for keywords (sliced): [${uniqueKeywords.slice(0, 4).join(', ')}]`);

    for (const keyword of uniqueKeywords.slice(0, 4)) {
      if (hooks.length >= limit) break;

      try {
        const url = `https://quotesapi.prayushadhikari.com.np/api/quotes?q=${encodeURIComponent(keyword)}&limit=${limit}`;
        const response = await fetch(url);

        if (response.ok) {
          const body = await response.json() as { data?: any[] };
          const quotesList = body.data;
          
          if (Array.isArray(quotesList) && quotesList.length > 0) {
            for (const item of quotesList) {
              if (!hooks.some(h => h.content === item.quote)) {
                hooks.push({
                  type: 'quote',
                  content: item.quote,
                  author: item.author,
                  source: 'Prayush Quotes API',
                  relevance_score: 0,
                  engagement_score: 0,
                  credibility_score: 0,
                  metadata: { categories: item.category, search_keyword: keyword }
                });
              }
            }
          }
        }
      } catch (err) {
        // Log silently
      }
    }

    // 3. Ultimate Fallback: Fetch JamesFT static quotes database (5400+ quotes) and filter via JS
    if (hooks.length === 0) {
      logger.info(`QuoteProvider: All dynamic search APIs failed or were empty. Querying static JamesFT database using all ${uniqueKeywords.length} keywords.`);
      try {
        const response = await fetch('https://raw.githubusercontent.com/JamesFT/Database-Quotes-JSON/master/quotes.json');
        if (response.ok) {
          const allQuotes = await response.json() as { quoteText: string; quoteAuthor: string }[];
          
          // Filter quotes containing any of our unique keywords
          for (const quote of allQuotes) {
            if (hooks.length >= limit) break;
            
            const textLower = quote.quoteText.toLowerCase();
            const matchesKeyword = uniqueKeywords.some(k => textLower.includes(k));
            
            if (matchesKeyword) {
              hooks.push({
                type: 'quote',
                content: quote.quoteText,
                author: quote.quoteAuthor || 'Unknown',
                source: 'Database-Quotes-JSON (Leonardo da Vinci / other authors)',
                relevance_score: 0,
                engagement_score: 0,
                credibility_score: 0,
                metadata: { static_fallback: true }
              });
            }
          }
          logger.info(`QuoteProvider: Collected ${hooks.length} quotes from static database.`);
        }
      } catch (err) {
        logger.error('QuoteProvider: Static database fallback failed', err);
      }
    }

    return hooks.slice(0, limit);
  }
}
