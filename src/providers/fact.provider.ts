import { Hook, HookProvider } from './provider.interface';
import { WikipediaProvider } from './wikipedia.provider';
import { OpenRouterService } from '../services/openrouter.service';

const wiki = new WikipediaProvider();
const openRouter = new OpenRouterService();

export class FactProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} surprising fact anomaly`,
      `${topic} controversy debate conflict`,
      `${topic} unexpected discovery`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    return openRouter.synthesizeTextHooks('surprising_fact', summaries, topic, subtopics, limit);
  }
}

export class DidYouKnowProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} trivia did you know`,
      `${topic} interesting facts history`,
      `${topic} obscure facts details`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    return openRouter.synthesizeTextHooks('did_you_know_fact', summaries, topic, subtopics, limit);
  }
}
