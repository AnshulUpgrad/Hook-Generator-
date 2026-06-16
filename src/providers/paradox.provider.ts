import { Hook, HookProvider } from './provider.interface';
import { WikipediaProvider } from './wikipedia.provider';
import { OpenRouterService } from '../services/openrouter.service';

const wiki = new WikipediaProvider();
const openRouter = new OpenRouterService();

export class ParadoxProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} paradox irony contradiction`,
      `${topic} unintended consequence double-edged`,
      `${topic} unexpected result anomaly`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    return openRouter.synthesizeTextHooks('paradox', summaries, topic, subtopics, limit);
  }
}
