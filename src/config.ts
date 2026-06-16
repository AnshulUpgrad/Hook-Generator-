import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config();

let openrouterModel = (process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash').trim();
if (openrouterModel === 'google/gemini-2.0-flash-exp:free') {
  openrouterModel = 'google/gemini-2.5-flash';
}

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  openrouterApiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
  openrouterModel,
  pexelsApiKey: (process.env.PEXELS_API_KEY || '').trim(),
  apiNinjasApiKey: (process.env.API_NINJAS_API_KEY || '').trim(),
};

// Simple validation
if (!config.openrouterApiKey || config.openrouterApiKey === 'your_openrouter_api_key_here') {
  console.warn('[WARN] OPENROUTER_API_KEY is not configured. LLM-based hooks synthesis and ranking will fail.');
}
