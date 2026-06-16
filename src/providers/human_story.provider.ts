import { Hook, HookProvider } from './provider.interface';
import { WikipediaProvider } from './wikipedia.provider';
import { OpenRouterService } from '../services/openrouter.service';

const wiki = new WikipediaProvider();
const openRouter = new OpenRouterService();

export class HumanStoryProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} personal stories experiences`,
      `${topic} profile interview biography`,
      `${topic} individual perspective narrative`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    return openRouter.synthesizeTextHooks('human_story', summaries, topic, subtopics, limit);
  }
}
