import { Hook, HookProvider } from './provider.interface';
import { WikipediaProvider } from './wikipedia.provider';
import { OpenRouterService } from '../services/openrouter.service';

const wiki = new WikipediaProvider();
const openRouter = new OpenRouterService();

export class ContradictionProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} criticism controversy debate`,
      `${topic} opposition disagreement backlash`,
      `${topic} ethical issues conflict`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    return openRouter.synthesizeTextHooks('contradiction', summaries, topic, subtopics, limit);
  }
}
