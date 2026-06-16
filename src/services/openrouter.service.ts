import { config } from '../config';
import { logger } from '../utils/logger';
import { Hook } from '../providers/provider.interface';
import { WikipediaSummary } from '../providers/wikipedia.provider';

export class OpenRouterService {
  private apiKey = config.openrouterApiKey;
  private model = config.openrouterModel;

  private async callOpenRouter(messages: any[], jsonFormat = true): Promise<string> {
    if (!this.apiKey || this.apiKey === 'your_openrouter_api_key_here') {
      throw new Error('OpenRouter API key is not configured in environment.');
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'Hook Retrieval API'
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        response_format: jsonFormat ? { type: 'json_object' } : undefined,
        temperature: 0.2
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error(`OpenRouter call failed with status ${response.status}`, errorText);
      throw new Error(`OpenRouter API error: ${response.statusText} (${response.status}) - ${errorText}`);
    }

    const result = await response.json() as any;
    return result.choices?.[0]?.message?.content || '';
  }

  private cleanJsonString(jsonStr: string): string {
    // Strip markdown code block formatting if present
    return jsonStr.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  }

  async extractTopicAndSubtopics(content: string): Promise<{ topic: string; subtopics: string[] }> {
    logger.info('OpenRouterService: Extracting topic and subtopics from content');
    const messages = [
      {
        role: 'system',
        content: 'You are an expert topic classifier. Analyze the provided text and identify the single main topic and 2-3 subtopics. Output your response strictly as a JSON object matching this schema: { "topic": "string", "subtopics": ["string"] }.'
      },
      {
        role: 'user',
        content: `Extract the topic and subtopics for the following text:\n\n${content}`
      }
    ];

    try {
      const responseText = await this.callOpenRouter(messages, true);
      const cleanJson = this.cleanJsonString(responseText);
      const data = JSON.parse(cleanJson);
      
      const topic = data.topic || 'General';
      const subtopics = Array.isArray(data.subtopics) ? data.subtopics : [];
      
      logger.info(`OpenRouterService: Extracted topic "${topic}" and subtopics: [${subtopics.join(', ')}]`);
      return { topic, subtopics };
    } catch (err) {
      logger.error('OpenRouterService: Topic extraction failed', err);
      // Fail-safe default
      return { topic: 'General Knowledge', subtopics: [] };
    }
  }

  async synthesizeTextHooks(
    type: string,
    summaries: WikipediaSummary[],
    topic: string,
    subtopics: string[],
    limit: number
  ): Promise<Hook[]> {
    logger.info(`OpenRouterService: Synthesizing ${limit} hooks of type: "${type}" for topic: "${topic}"`);

    // Prepare Wikipedia context
    const wikiContext = summaries.length > 0 
      ? summaries.map(s => `Article: ${s.title}\nURL: ${s.url}\nContent: ${s.extract}`).join('\n\n---\n\n')
      : '';

    if (!wikiContext) {
      logger.info(`OpenRouterService: No Wikipedia context available for "${type}". Skipping to avoid AI synthesis.`);
      return [];
    }

    const systemPrompt = `You are an expert factual editor and information extractor. 
Your goal is to extract up to ${limit} distinct, highly engaging hook candidates of the type "${type}" about the topic "${topic}" (subtopics: ${subtopics.join(', ')}).

${
  type === 'surprising_fact' ? 'Extract facts that are highly counter-intuitive, shocking, or surprising.' :
  type === 'historical_anecdote' ? 'Extract short historical narratives or occurrences.' :
  type === 'statistic' ? 'Extract concrete data points, metrics, percentages, or figures.' :
  type === 'case_study' ? 'Extract real-world case examples of organizations, projects, or applications.' :
  type === 'did_you_know_fact' ? 'Format the extracted fact in a classic "Did you know that...?" trivia style.' :
  type === 'famous_example' ? 'Extract famous, well-known instances, objects, or people.' :
  type === 'real_world_story' ? 'Extract short human-centric stories, real-world events, or narratives.' :
  'Extract interesting hook content.'
}

Strict Requirements:
1. Ground the hooks STRICTLY and ONLY in the provided Wikipedia search context. 
2. Do NOT synthesize, extrapolate, or generate any information from your own internal knowledge. If the provided context does not contain sufficient details to form a hook of type "${type}", return an empty array: {"hooks": []}.
3. Every hook must specify its concrete source (e.g. name of the Wikipedia article) and the exact source URL provided in the context.
4. The content must be highly polished, concise (1-3 sentences), and capture immediate attention.
5. Output your response strictly as a JSON object containing a "hooks" array:
{
  "hooks": [
    {
      "type": "${type}",
      "content": "The hook content...",
      "source": "Name of source",
      "url": "https://en.wikipedia.org/wiki/...",
      "author": "Author name (if applicable, otherwise omit)"
    }
  ]
}
Do not include any other text.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Context:\n${wikiContext}\n\nGenerate the hooks now.` }
    ];

    try {
      const responseText = await this.callOpenRouter(messages, true);
      const cleanJson = this.cleanJsonString(responseText);
      const data = JSON.parse(cleanJson);
      
      const hooks: Hook[] = [];
      if (data.hooks && Array.isArray(data.hooks)) {
        for (const h of data.hooks) {
          hooks.push({
            type: h.type || type,
            content: h.content || '',
            source: h.source || 'Verified Source',
            url: h.url,
            author: h.author,
            relevance_score: 0,
            engagement_score: 0,
            credibility_score: 0
          });
        }
      }
      logger.info(`OpenRouterService: Successfully synthesized ${hooks.length} hooks of type "${type}"`);
      return hooks.slice(0, limit);
    } catch (err) {
      logger.error(`OpenRouterService: Hook synthesis failed for type "${type}"`, err);
      return [];
    }
  }

  async rankAndScoreHooks(content: string, candidates: Hook[]): Promise<Hook[]> {
    if (candidates.length === 0) return [];
    logger.info(`OpenRouterService: Joint scoring ${candidates.length} candidates`);

    // Prepare candidate list for LLM context (excluding scores)
    const formattedCandidates = candidates.map((c, index) => ({
      index,
      type: c.type,
      content: c.content,
      source: c.source
    }));

    const systemPrompt = `You are an expert editor. Score the candidate hooks on how effectively they would serve as a hook for the provided essay/article.
    
For each candidate (by index), assign three scores between 0.00 and 1.00:
1. connection_score: how strongly the hook connects back to the specific theme and thesis of the essay (avoiding generic quotes).
2. hook_potential_score: how attention-grabbing, surprising, stakes-driven, controversial, or novel it is.
3. credibility_score: how trustworthy and well-sourced the hook content is.

You must also assign a "group_id" (a short slug, e.g., "mbti_copyright_ruling", "rorschach_test_validity", "chatgpt_user_growth") that represents the core fact, event, or entity described in this hook. If multiple hooks refer to the exact same underlying event or fact, they MUST receive the exact same "group_id". This will help us prevent category collapse.

Output your response strictly as a JSON object containing a "scores" array:
{
  "scores": [
    {
      "index": 0,
      "connection_score": 0.95,
      "hook_potential_score": 0.88,
      "credibility_score": 0.99,
      "group_id": "slug_representing_fact"
    }
  ]
}
Ensure there is an entry for every candidate index. Do not include any other text.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Essay Text:\n${content}\n\nCandidate Hooks:\n${JSON.stringify(formattedCandidates, null, 2)}`
      }
    ];

    try {
      const responseText = await this.callOpenRouter(messages, true);
      const cleanJson = this.cleanJsonString(responseText);
      const data = JSON.parse(cleanJson);
      
      const scoredCandidates = [...candidates];
      if (data.scores && Array.isArray(data.scores)) {
        for (const item of data.scores) {
          const idx = item.index;
          if (idx !== undefined && idx >= 0 && idx < scoredCandidates.length) {
            const conn = item.connection_score ?? 0.5;
            const pot = item.hook_potential_score ?? 0.5;
            const cred = item.credibility_score ?? 0.5;
            const groupId = item.group_id || `group_${idx}`;
            
            // Calculate final weighted score: 50% connection, 40% hook potential, 10% credibility
            const finalScore = 0.5 * conn + 0.4 * pot + 0.1 * cred;
            
            scoredCandidates[idx] = {
              ...scoredCandidates[idx],
              relevance_score: conn,
              engagement_score: pot,
              credibility_score: cred,
              score: Math.round(finalScore * 100) / 100, // round to 2 decimals
              metadata: {
                ...scoredCandidates[idx].metadata,
                group_id: groupId
              }
            };
          }
        }
      }
      return scoredCandidates;
    } catch (err) {
      logger.error('OpenRouterService: Joint scoring failed, applying default fallback scores', err);
      // Fallback: assign uniform scores
      return candidates.map(c => ({
        ...c,
        relevance_score: 0.5,
        engagement_score: 0.5,
        credibility_score: 0.5,
        score: 0.5,
        metadata: {
          ...c.metadata,
          group_id: `group_fallback_${Math.random().toString(36).substring(7)}`
        }
      }));
    }
  }


  async generateIntroductionHooks(
    content: string,
    candidates: Hook[],
    styles: string[] = [
      'quote',
      'surprising_fact',
      'historical_anecdote',
      'statistic',
      'image',
      'case_study',
      'did_you_know_fact',
      'famous_example',
      'real_world_story'
    ]
  ): Promise<any[]> {
    if (candidates.length === 0) return [];
    logger.info(`OpenRouterService: Generating introduction hooks for ${styles.length} styles`);

    // Clean and select top candidate hook info to pass to prompt
    const formattedCandidates = candidates.map((c, idx) => ({
      index: idx,
      type: c.type,
      content: c.content,
      source: c.source,
      author: c.author,
      url: c.url
    }));

    const systemPrompt = `You are an expert copywriter and essay editor. Your task is to write highly engaging introductory hook paragraphs (2-3 sentences) for an essay.
For each style requested in the styles list, select the single most appropriate candidate hook from the provided list, weave its fact/quote/statistic/story naturally into the beginning of the paragraph, and transition smoothly into the main theme of the essay.

Styles and instructions:
- quote: Must open with a powerful quotation candidate, explain its significance briefly, and bridge to the essay.
- surprising_fact: Must start with a counter-intuitive or shocking fact candidate and bridge to the essay theme.
- historical_anecdote: Must start with a brief historical occurrence or anecdote candidate and draw a connection to the essay.
- statistic: Must start with a startling statistic/metric candidate and bridge directly to the essay theme.
- image: Must describe a highly evocative visual image/suggestion candidate, explain its symbolic meaning, and transition to the essay.
- case_study: Must describe a real-world case study candidate (organization, project, or application), outline its outcome, and transition to the essay.
- did_you_know_fact: Must format the opening in a classic "Did you know that...?" trivia style using the fact candidate, then connect it to the essay theme.
- famous_example: Must open with a famous, well-known instance or person candidate and connect it to the essay.
- real_world_story: Must tell a brief human-centric narrative or real-world event candidate and transition to the essay.

Output Format:
You must output your response strictly as a JSON object matching this schema:
{
  "introductions": [
    {
      "style": "string (the style name)",
      "text": "string (the fully written introduction hook paragraph)",
      "candidate_used": {
        "type": "string (type of the candidate hook)",
        "content": "string (content of the candidate hook)",
        "source": "string (source of the candidate hook)",
        "url": "string (url of the candidate hook, if present)"
      }
    }
  ]
}
Only output valid JSON. Do not include any other text or explanation.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Essay Content:\n${content}\n\nCandidate Hooks List:\n${JSON.stringify(formattedCandidates, null, 2)}\n\nRequested Styles:\n${JSON.stringify(styles)}`
      }
    ];

    try {
      const responseText = await this.callOpenRouter(messages, true);
      const cleanJson = this.cleanJsonString(responseText);
      const data = JSON.parse(cleanJson);
      
      if (data.introductions && Array.isArray(data.introductions)) {
        return data.introductions;
      }
      return [];
    } catch (err) {
      logger.error('OpenRouterService: Hook generation failed', err);
      return [];
    }
  }

  async synthesizeCompositeHooks(content: string, candidates: Hook[]): Promise<any[]> {
    if (candidates.length === 0) return [];
    logger.info(`OpenRouterService: Synthesizing composite hooks using ${candidates.length} candidates`);

    const formattedCandidates = candidates.map((c, idx) => ({
      index: idx,
      type: c.type,
      content: c.content,
      source: c.source,
      author: c.author,
      url: c.url
    }));

    const systemPrompt = `You are an expert copywriter and editor. Your task is to write 4 distinct, highly engaging composite introductory hook paragraphs (2-3 sentences each) for the provided essay. Each composite hook must seamlessly blend together exactly two candidate hooks from the provided list.

Here are the 4 composite styles to generate:
1. Quote + Statistic: Open with a compelling quote to set the tone, then immediately ground it with a hard statistic and transition to the essay.
2. Story + Statistic: Start with a brief human story or business case study to build empathy, then show the scale of the issue using a statistic and transition to the essay.
3. Trivia + Quote: Grab attention with a surprising "Did You Know?" or surprising fact, then validate it using a powerful quote and transition to the essay.
4. Visual + Historical: Paint a vivid picture using the image suggestion, then bridge it to a historical parallel or context and transition to the essay.

Output Format:
You must output your response strictly as a JSON object matching this schema:
{
  "composite_hooks": [
    {
      "combination_type": "Quote + Statistic | Story + Statistic | Trivia + Quote | Visual + Historical",
      "hook_text": "string (the fully written composite introduction hook paragraph)",
      "elements_used": [
        {
          "type": "string (type of the candidate hook)",
          "content": "string (content of the candidate hook)",
          "source": "string (source of the candidate hook)",
          "url": "string (url of the candidate hook, if present)"
        }
      ]
    }
  ]
}
Only output valid JSON. Do not include any other text or explanation.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Essay Content:\n${content}\n\nCandidate Hooks List:\n${JSON.stringify(formattedCandidates, null, 2)}`
      }
    ];

    try {
      const responseText = await this.callOpenRouter(messages, true);
      const cleanJson = this.cleanJsonString(responseText);
      const data = JSON.parse(cleanJson);
      
      if (data.composite_hooks && Array.isArray(data.composite_hooks)) {
        return data.composite_hooks;
      }
      return [];
    } catch (err) {
      logger.error('OpenRouterService: Composite hook synthesis failed', err);
      return [];
    }
  }
}
