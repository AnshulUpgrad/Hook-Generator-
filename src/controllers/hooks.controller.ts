import { Request, Response } from 'express';
import { QuoteProvider } from '../providers/quote.provider';
import { ImageProvider } from '../providers/image.provider';
import { FactProvider, DidYouKnowProvider } from '../providers/fact.provider';
import { StatisticProvider } from '../providers/statistic.provider';
import { HistoricalParallelProvider } from '../providers/historical_parallel.provider';
import { HumanStoryProvider } from '../providers/human_story.provider';
import { IndustryExampleProvider } from '../providers/industry_example.provider';
import { BusinessCaseStudyProvider } from '../providers/business_case_study.provider';
import { ContradictionProvider } from '../providers/contradiction.provider';
import { ParadoxProvider } from '../providers/paradox.provider';
import { HookProvider, Hook } from '../providers/provider.interface';
import { OpenRouterService } from '../services/openrouter.service';
import { logger } from '../utils/logger';

const openRouter = new OpenRouterService();

// Map allowed_types to provider instances
const providerMap: Record<string, HookProvider> = {
  quote: new QuoteProvider(),
  image: new ImageProvider(),
  surprising_fact: new FactProvider(),
  did_you_know_fact: new DidYouKnowProvider(),
  statistic: new StatisticProvider(),
  historical_parallel: new HistoricalParallelProvider(),
  human_story: new HumanStoryProvider(),
  industry_example: new IndustryExampleProvider(),
  business_case_study: new BusinessCaseStudyProvider(),
  contradiction: new ContradictionProvider(),
  paradox: new ParadoxProvider()
};

// All valid types supported by the API
const allTypes = Object.keys(providerMap);


export const searchHooks = async (req: Request, res: Response) => {
  try {
    const { content, max_results = 10, allowed_types, generate_introductions = false } = req.body;

    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid required parameter: "content" must be a string.' });
    }

    // Determine types to search and map legacy types for backward compatibility
    let typesToSearch = allTypes;
    if (Array.isArray(allowed_types)) {
      typesToSearch = allowed_types
        .map(t => t.toLowerCase().trim())
        .map(t => {
          if (t === 'image_suggestion') return 'image';
          if (t === 'historical_anecdote') return 'historical_parallel';
          if (t === 'famous_example') return 'industry_example';
          if (t === 'real_world_story') return 'human_story';
          if (t === 'case_study') return 'business_case_study';
          return t;
        })
        .filter(t => allTypes.includes(t));
    }

    if (typesToSearch.length === 0) {
      return res.status(400).json({ error: 'No valid hook types specified in "allowed_types".' });
    }

    logger.info(`searchHooks: Processing request. Allowed types: [${typesToSearch.join(', ')}]. Max results: ${max_results}`);

    // 1. Topic Extraction
    const { topic, subtopics } = await openRouter.extractTopicAndSubtopics(content);

    // 2. Parallel Candidate Retrieval (Pull up to 5 for each type)
    const retrievalPromises = typesToSearch.map(async (type) => {
      const provider = providerMap[type];
      if (!provider) return [];
      try {
        // Pull top 5 for each category
        const results = await provider.search(topic, subtopics, 5);
        return results;
      } catch (err) {
        logger.error(`searchHooks: Error retrieving candidates for type "${type}"`, err);
        return [];
      }
    });

    const candidatesNested = await Promise.all(retrievalPromises);
    const allCandidates = candidatesNested.flat();

    logger.info(`searchHooks: Retrieved a total of ${allCandidates.length} raw candidates across all categories.`);

    if (allCandidates.length === 0) {
      return res.json({
        topic,
        hooks: []
      });
    }

    // 3. Joint Scoring & Ranking
    const scoredCandidates = await openRouter.rankAndScoreHooks(content, allCandidates);

    // 4. Sort and Apply Programmatic Diversity Filter (Duplicate Suppression)
    const pool = [...scoredCandidates].sort((a, b) => (b.score || 0) - (a.score || 0));
    const seenGroups = new Set<string>();
    const deduplicatedPool: Hook[] = [];

    for (const hook of pool) {
      const groupId = hook.metadata?.group_id;
      if (groupId) {
        if (!seenGroups.has(groupId)) {
          seenGroups.add(groupId);
          deduplicatedPool.push(hook);
        } else {
          logger.info(`searchHooks: Suppressing duplicate hook in group "${groupId}": "${hook.content.substring(0, 50)}..."`);
        }
      } else {
        deduplicatedPool.push(hook);
      }
    }

    // 5. Select top results with category constraints
    const selected: Hook[] = [];
    const extractBest = (filterFn: (h: Hook) => boolean): Hook | null => {
      const idx = deduplicatedPool.findIndex(filterFn);
      if (idx !== -1) {
        const [item] = deduplicatedPool.splice(idx, 1);
        return item;
      }
      return null;
    };

    // Extract representatives for each required category
    const reqQuote = extractBest(h => h.type === 'quote');
    const reqFact = extractBest(h => h.type === 'surprising_fact');
    const reqStat = extractBest(h => h.type === 'statistic');
    const reqDidYouKnow = extractBest(h => h.type === 'did_you_know_fact');
    const reqExampleOrStory = extractBest(h => h.type === 'business_case_study' || h.type === 'human_story' || h.type === 'industry_example');

    if (reqQuote) selected.push(reqQuote);
    if (reqFact) selected.push(reqFact);
    if (reqStat) selected.push(reqStat);
    if (reqDidYouKnow) selected.push(reqDidYouKnow);
    if (reqExampleOrStory) selected.push(reqExampleOrStory);

    // Fill the remaining slots up to max_results from the rest of the pool
    const needed = Math.max(0, Number(max_results) - selected.length);
    const fillers = deduplicatedPool.slice(0, needed);
    
    const rankedHooks = [...selected, ...fillers]
      .sort((a, b) => (b.score || 0) - (a.score || 0));

    logger.info(`searchHooks: Returning top ${rankedHooks.length} hooks (with enforced category guarantees and diversity).`);

    const responseData: any = {
      topic,
      hooks: rankedHooks
    };

    if (generate_introductions) {
      logger.info('searchHooks: Auto-generating composite introduction hooks using top candidates.');
      const compositeHooks = await openRouter.synthesizeCompositeHooks(content, rankedHooks);
      responseData.composite_hooks = compositeHooks;
      
      // Map to introductions field for backward compatibility
      responseData.introductions = compositeHooks.map(ch => ({
        style: ch.combination_type,
        text: ch.hook_text,
        candidate_used: ch.elements_used?.[0]
      }));
    }

    return res.json(responseData);
  } catch (err: any) {
    logger.error('searchHooks: Internal error processing search', err);
    return res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
};

export const generateHooks = async (req: Request, res: Response) => {
  try {
    const { content, selected_hooks } = req.body;

    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid required parameter: "content" must be a string.' });
    }

    if (!selected_hooks || !Array.isArray(selected_hooks)) {
      return res.status(400).json({ error: 'Missing or invalid required parameter: "selected_hooks" must be an array.' });
    }

    logger.info(`generateHooks: Processing composite hook generation request with ${selected_hooks.length} candidates.`);

    const compositeHooks = await openRouter.synthesizeCompositeHooks(content, selected_hooks);

    return res.json({
      composite_hooks: compositeHooks,
      introductions: compositeHooks.map(ch => ({
        style: ch.combination_type,
        text: ch.hook_text,
        candidate_used: ch.elements_used?.[0]
      }))
    });
  } catch (err: any) {
    logger.error('generateHooks: Internal error processing hook generation', err);
    return res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
};

export const searchHooksByTopic = async (req: Request, res: Response) => {
  try {
    const { topic, hook_type, max_results = 10 } = req.body;

    if (!topic || typeof topic !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid required parameter: "topic" must be a string.' });
    }

    if (!hook_type || typeof hook_type !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid required parameter: "hook_type" must be a string.' });
    }

    // Map legacy categories
    let typeNormalized = hook_type.toLowerCase().trim();
    if (typeNormalized === 'image_suggestion') typeNormalized = 'image';
    if (typeNormalized === 'historical_anecdote') typeNormalized = 'historical_parallel';
    if (typeNormalized === 'famous_example') typeNormalized = 'industry_example';
    if (typeNormalized === 'real_world_story') typeNormalized = 'human_story';
    if (typeNormalized === 'case_study') typeNormalized = 'business_case_study';

    const provider = providerMap[typeNormalized];

    if (!provider) {
      return res.status(400).json({ error: `Unsupported hook_type: "${hook_type}". Supported types are: ${allTypes.join(', ')}` });
    }

    logger.info(`searchHooksByTopic: Retrieving hooks on "${topic}" for type "${typeNormalized}"`);

    // Fetch up to max_results from the provider
    const results = await provider.search(topic, [], Number(max_results));
    
    // Assign mock/default scores since there is no essay context to evaluate relevance
    const hooksWithScores = results.map(h => ({
      ...h,
      relevance_score: 1.0,
      engagement_score: 0.8,
      credibility_score: 0.9,
      score: 0.91
    }));

    return res.json({
      hooks: hooksWithScores
    });
  } catch (err: any) {
    logger.error('searchHooksByTopic: Internal error processing search by topic', err);
    return res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
};

