import { Hook, HookProvider } from './provider.interface';
import { WikipediaProvider } from './wikipedia.provider';
import { OpenRouterService } from '../services/openrouter.service';

const wiki = new WikipediaProvider();
const openRouter = new OpenRouterService();

export class StatisticProvider implements HookProvider {
  async search(topic: string, subtopics: string[], limit: number): Promise<Hook[]> {
    const queries = [
      `${topic} statistics`,
      `${topic} survey percentage data`,
      `${topic} demographics metrics`
    ];
    const summaries = await wiki.getSummaries(queries, limit);
    const hooks = await openRouter.synthesizeTextHooks('statistic', summaries, topic, subtopics, limit);
    
    // Validate hooks contain actual statistic figures (not just 4-digit years)
    return hooks.filter(h => {
      const numbers = h.content.match(/\b\d+(?:\.\d+)?%?\b/g);
      if (!numbers) return false;
      const actualStats = numbers.filter(num => {
        const val = parseFloat(num);
        const isYear = val >= 1700 && val <= 2100 && !num.includes('.') && !num.includes('%');
        return !isYear;
      });
      return actualStats.length > 0;
    });
  }
}

