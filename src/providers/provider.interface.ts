export interface Hook {
  type: string;
  content: string;
  source: string;
  url?: string;
  author?: string;
  image_url?: string;
  
  relevance_score: number;
  engagement_score: number;
  credibility_score: number;
  score?: number; // Final weighted score: 0.6 * relevance + 0.3 * engagement + 0.1 * credibility

  metadata?: Record<string, any>;
}

export interface HookProvider {
  search(topic: string, subtopics: string[], limit: number): Promise<Hook[]>;
}
