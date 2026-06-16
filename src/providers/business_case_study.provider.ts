import { Hook, HookProvider } from './provider.interface';
import { WikipediaProvider } from './wikipedia.provider';
import { OpenRouterService } from '../services/openrouter.service';

const wiki = new WikipediaProvider();
const openRouter = new OpenRouterService();

export class BusinessCaseStudyProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} case study business company`,
      `${topic} implementation project deployment`,
      `${topic} workflow integration organization`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    return openRouter.synthesizeTextHooks('business_case_study', summaries, topic, subtopics, limit);
  }
}
