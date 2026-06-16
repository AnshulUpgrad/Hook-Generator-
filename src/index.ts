import app from './app';
import { config } from './config';
import { logger } from './utils/logger';

const PORT = config.port;

app.listen(PORT, () => {
  logger.info(`==================================================`);
  logger.info(`  Hook Retrieval API server is running on port ${PORT} `);
  logger.info(`  Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`  Model: ${config.openrouterModel}`);
  logger.info(`  API Keys configured:`);
  logger.info(`    - OpenRouter: ${config.openrouterApiKey ? 'Yes' : 'No (Required)'}`);
  logger.info(`    - Pexels: ${config.pexelsApiKey ? 'Yes' : 'No (Optional)'}`);
  logger.info(`    - API-Ninjas: ${config.apiNinjasApiKey ? 'Yes' : 'No (Optional)'}`);
  logger.info(`==================================================`);
});
