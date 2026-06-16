# Quickstart & Handover: Hook Generator Integration

Welcome! This document provides instructions for an AI agent or developer to install, spin up, and integrate the **Composite Hook Synthesizer** service into another workspace.

---

## 1. Project Overview

The **Composite Hook Synthesizer** is a TypeScript microservice running on Express. It queries Wikipedia, API-Ninjas, and Pexels in parallel using category-specific search terms, programmatically filters out duplicate facts, and uses Gemini (via OpenRouter) to write 4 distinct composite introductory hooks (combining quotes, stats, stories, and visuals).

---

## 2. Quickstart Setup

### Step 1: Install Dependencies
Run from the project root:
```bash
npm install
```

### Step 2: Configure Environment Variables
Copy the `.env.example` to `.env` and configure your API keys:
```bash
cp .env.example .env
```
Ensure the following key is set in `.env`:
* `OPENROUTER_API_KEY`: Generate one for free at [openrouter.ai](https://openrouter.ai/).

*(Optional keys for Pexels and API-Ninjas can be added if available; the system automatically falls back to Wikipedia/Wikiquote scraping if keys are omitted.)*

### Step 3: Start the Service
You can start the server in production mode using our automation script:
```bash
node start_service.js
```
The server runs on **port 3000** by default. You can check health by calling `GET http://localhost:3000/health`.

---

## 3. Core API Endpoints

### 1. `POST /hooks/search`
Retrieves candidates and writes composite introductory hooks.

* **Payload Structure**:
  ```json
  {
    "content": "Full text or summary of the article/essay...",
    "max_results": 10,
    "generate_introductions": true
  }
  ```
* **Output Schema**:
  - `topic`: Extracted main topic string.
  - `hooks`: Scored, deduplicated raw candidate facts.
  - `composite_hooks`: 4 weaved introductory options:
    - `Quote + Statistic`
    - `Story + Statistic`
    - `Trivia + Quote`
    - `Visual + Historical`

### 2. `POST /hooks/generate`
Generates composite hooks from explicitly provided elements.

* **Payload Structure**:
  ```json
  {
    "content": "Article body text...",
    "selected_hooks": [
      { "type": "quote", "content": "All our knowledge...", "source": "Da Vinci" },
      { "type": "statistic", "content": "MBTI used by 10,000 businesses...", "source": "Wikipedia" }
    ]
  }
  ```

---

## 4. Integration Blueprint for AI Agents

To integrate this tool programmatically inside your code, copy-paste these two files into your workspace:

### File 1: Server Manager (`hookOrchestrator.js`)
Use this class to automatically boot the server in the background, wait for it to be healthy, and shut it down when finished.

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
    if (await this.isHealthy()) return;

    this.process = spawn('node', ['start_service.js'], {
      cwd: this.subdirPath,
      shell: true,
      stdio: 'ignore'
    });

    for (let i = 0; i < 30; i++) {
      if (await this.isHealthy()) return;
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('Hook Generator service failed to start.');
  }

  stop() {
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }
}

module.exports = HookOrchestrator;
```

### File 2: Agent Tool Definition
Define this tool configuration inside your AI agent framework (like LangChain, LlamaIndex, or raw function calling):

```javascript
const HookOrchestrator = require('./hookOrchestrator');
const orchestrator = new HookOrchestrator('./tools/hook-generator');

const hookRetrievalTool = {
  name: "retrieve_composite_hooks",
  description: "Queries Wikipedia, Quote databases, and Pexels for distinct hook candidates (stats, quotes, cases) and weaves them into 4 composite introductory paragraphs.",
  parameters: {
    type: "object",
    properties: {
      content: {
        type: "string",
        description: "The full text or summary of the article/essay to write hooks for."
      }
    },
    required: ["content"]
  },
  execute: async (args) => {
    await orchestrator.start();
    const response = await fetch(`${orchestrator.serverUrl}/hooks/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: args.content,
        generate_introductions: true
      })
    });
    if (!response.ok) throw new Error(`API failed: ${response.statusText}`);
    return await response.json();
  }
};
```
