# Integration Plan - Hook Generator Service

This document guides other AI agents or systems on how to pull, boot, and integrate the Hook Generator service into their main project.

---

## 1. Setup & Subdirectory Cloning

To integrate this tool, clone this repository directly into a subdirectory of your main workspace (e.g. `./tools/hook-generator`):

```bash
git clone https://github.com/AnshulUpgrad/Hook-Generator- ./tools/hook-generator
```

### Environment Configuration
The service requires an OpenRouter API key. Copy the `.env.example` to `.env` inside the subdirectory and set the keys:
```bash
cd ./tools/hook-generator
cp .env.example .env
# Open .env and add OPENROUTER_API_KEY
```

---

## 2. Server Management (The Orchestrator)

The main application can programmatically manage the lifecycle of the Hook Generator server. Below is a helper class in Node.js/JavaScript (`hookOrchestrator.js`) that handles automatic startup, health-checking, and shutdown.

```javascript
const { spawn } = require('child_process');
const path = require('path');

class HookOrchestrator {
  constructor(subdirPath = './tools/hook-generator', port = 3000) {
    this.subdirPath = path.resolve(subdirPath);
    this.port = port;
    this.serverUrl = `http://localhost:${port}`;
    this.process = null;
  }

  async isHealthy() {
    try {
      const res = await fetch(`${this.serverUrl}/health`);
      if (res.ok) {
        const data = await res.json();
        return data.status === 'OK';
      }
    } catch (e) {}
    return false;
  }

  async start() {
    if (await this.isHealthy()) {
      console.log('Hook Generator service is already running.');
      return;
    }

    console.log('Spawning Hook Generator server process...');
    this.process = spawn('node', ['start_service.js'], {
      cwd: this.subdirPath,
      shell: true,
      stdio: 'ignore'
    });

    // Poll health endpoint (max 15 seconds)
    for (let i = 0; i < 30; i++) {
      if (await this.isHealthy()) {
        console.log('Hook Generator service is ready.');
        return;
      }
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('Hook Generator service failed to start.');
  }

  stop() {
    if (this.process) {
      console.log('Stopping Hook Generator service process...');
      this.process.kill();
      this.process = null;
    }
  }
}

module.exports = HookOrchestrator;
```

---

## 3. Invoking the Tool (AI Agent Wrapper)

If your main project is an LLM-based agent (e.g. using LangChain, OpenAI API, or Gemini API), you should wrap the Hook Generator API call as a tool.

### JavaScript Agent Tool Definition
```javascript
const HookOrchestrator = require('./hookOrchestrator');
const orchestrator = new HookOrchestrator('./tools/hook-generator');

const hookRetrievalTool = {
  name: "retrieve_composite_hooks",
  description: "Retrieves distinct raw quotes, statistics, and facts and synthesizes them into 4 composite hook paragraphs for an essay.",
  execute: async (args) => {
    // 1. Ensure service is running
    await orchestrator.start();

    // 2. Query endpoint
    const response = await fetch(`${orchestrator.serverUrl}/hooks/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: args.content,
        max_results: 10,
        generate_introductions: true
      })
    });

    if (!response.ok) {
      throw new Error(`Tool invocation failed: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      topic: data.topic,
      composite_hooks: data.composite_hooks
    };
  }
};
```
Using this pattern, the AI agent can boot the server on-demand, fetch high-quality composite hooks, and shut it down or leave it running in the background.
