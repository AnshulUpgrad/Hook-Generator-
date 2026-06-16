import app from './app';
import { Server } from 'http';

const PORT = 3001;
let server: Server;

async function runTests() {
  // 1. Start the server on port 3001
  server = app.listen(PORT, async () => {
    console.log(`Test server running on port ${PORT}`);
    try {
      await testAutoGeneration();
      await testManualGeneration();
      console.log('\nAll tests completed successfully!');
      process.exit(0);
    } catch (error) {
      console.error('\nTest execution failed:', error);
      process.exit(1);
    }
  });
}

const sampleEssay = `Artificial intelligence is changing the nature of creative writing. Many authors are now using Large Language Models to outline plots, brainstorm character names, and refine prose. While this increases productivity, it raises serious questions about authenticity and copyright.`;

async function testAutoGeneration() {
  console.log('\n--- Testing Auto-Generation via /hooks/search ---');
  const response = await fetch(`http://localhost:${PORT}/hooks/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: sampleEssay,
      max_results: 5,
      allowed_types: ['quote', 'statistic', 'surprising_fact'],
      generate_introductions: true,
      introduction_styles: ['statistic', 'question', 'narrative', 'quote']
    })
  });

  if (!response.ok) {
    throw new Error(`Search failed: ${response.statusText} (${response.status})`);
  }

  const data = await response.json() as any;
  console.log('Topic Extracted:', data.topic);
  console.log('Hooks retrieved:', data.hooks?.length);
  
  if (!data.hooks || !Array.isArray(data.hooks) || data.hooks.length === 0) {
    throw new Error('No hooks returned in search response.');
  }

  console.log('Introductions generated:', data.introductions?.length);
  if (!data.introductions || !Array.isArray(data.introductions) || data.introductions.length === 0) {
    throw new Error('No introductions returned when generate_introductions was true.');
  }

  // Print generated introductions
  data.introductions.forEach((intro: any) => {
    console.log(`\nStyle: ${intro.style.toUpperCase()}`);
    console.log(`Text: "${intro.text}"`);
    console.log(`Based on Candidate: [${intro.candidate_used?.type}] "${intro.candidate_used?.content.substring(0, 60)}..."`);
  });
}

async function testManualGeneration() {
  console.log('\n--- Testing Standalone /hooks/generate ---');
  
  const mockCandidates = [
    {
      type: 'statistic',
      content: 'According to a study, 23% of professional writers report using AI tools.',
      source: 'Wikipedia (Artificial Intelligence)'
    },
    {
      type: 'quote',
      content: 'The question is not whether machines think but whether men do.',
      author: 'B.F. Skinner',
      source: 'API-Ninjas Quotes'
    }
  ];

  const response = await fetch(`http://localhost:${PORT}/hooks/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: sampleEssay,
      selected_hooks: mockCandidates,
      styles: ['statistic', 'quote', 'analogy']
    })
  });

  if (!response.ok) {
    throw new Error(`Generation failed: ${response.statusText} (${response.status})`);
  }

  const data = await response.json() as any;
  console.log('Introductions generated manually:', data.introductions?.length);

  if (!data.introductions || !Array.isArray(data.introductions) || data.introductions.length === 0) {
    throw new Error('No introductions returned in manual generation.');
  }

  data.introductions.forEach((intro: any) => {
    console.log(`\nStyle: ${intro.style.toUpperCase()}`);
    console.log(`Text: "${intro.text}"`);
    console.log(`Based on: [${intro.candidate_used?.type}] "${intro.candidate_used?.content}"`);
  });
}

runTests();
