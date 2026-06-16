# Composite Hook Synthesizer API (v2)

A Node.js & TypeScript API for retrieving highly engaging, verified raw hook building blocks (quotes, facts, statistics, historical parallels, etc.) and weaving them into **Composite Hook Paragraphs** (2-3 sentences) designed to pull readers into an article.

This project is built to run locally or as a microservice, using free Gemini endpoints via **OpenRouter**.

---

## Architecture & Features

This tool uses a multi-step retrieval and synthesis pipeline:
1. **Targeted Query Routing**: Each category uses a unique search template to Wikipedia, preventing overlap at the query layer.
2. **Statistic Validation**: Programmatically validates statistic candidates to ensure they contain actual numbers/percentages (excluding simple 4-digit years).
3. **Semantic Grouping & Deduplication**: The joint scoring layer clusters candidates under semantic `group_id` tags. Duplicates are suppressed to prevent category collapse.
4. **Composite Synthesis**: Takes ranked, unique candidates and synthesizes **4 distinct composite hook paragraphs**:
   - `Quote + Statistic`
   - `Story + Statistic`
   - `Trivia + Quote`
   - `Visual + Historical`

---

## Hook Categories (9 Redesigned Styles)

1. `quote`: Famous quote about creativity, technology, or the topic.
2. `surprising_fact`: Shocking, counter-intuitive fact.
3. `statistic`: Concrete metrics, percentages, counts, growth figures (validated).
4. `historical_parallel`: Precedent or event in history mirroring the modern topic.
5. `image`: Metaphorical scene suggestion.
6. `business_case_study`: Corporate, organizational, or workflow implementation.
7. `did_you_know_fact`: Trivia/did-you-know.
8. `industry_example`: Famous/well-known instance in the industry.
9. `human_story`: Individual human-centric story or profile.
10. `contradiction`: Tension, debates, conflicts.
11. `paradox`: Ironies and self-contradictory aspects.

---

## API Endpoints

### 1. `POST /hooks/search`
Retrieves, scores, and groups raw hook candidates, then synthesizes composite hooks.

#### Request Body
```json
{
  "content": "Artificial intelligence is changing the nature of creative writing...",
  "max_results": 10,
  "generate_introductions": true
}
```

#### Response Fields
- `topic`: Extracted main topic.
- `hooks`: Array of deduplicated, scored raw candidate building blocks.
- `composite_hooks`: Array of generated composite hook options:
  ```json
  [
    {
      "combination_type": "Quote + Statistic",
      "hook_text": "Leonardo da Vinci once posited... Yet, when it comes to... the MBTI is taken by over 50 million people...",
      "elements_used": [
        { "type": "quote", "content": "..." },
        { "type": "statistic", "content": "..." }
      ]
    }
  ]
  ```

### 2. `POST /hooks/generate`
Weaves user-selected raw hook candidates into composite hook paragraphs.

#### Request Body
```json
{
  "content": "Article body text...",
  "selected_hooks": [
    {
      "type": "quote",
      "content": "The question is not whether machines think but whether men do.",
      "source": "B.F. Skinner"
    },
    {
      "type": "statistic",
      "content": "According to a study, 23% of professional writers report using AI tools.",
      "source": "Wikipedia"
    }
  ]
}
```

#### Response
Returns `composite_hooks` generated from the provided elements.

---

## How to Run

### Install Dependencies
```bash
npm install
```

### Start in Production Mode
```bash
node start_service.js
```

### Start in Development Mode
```bash
npm run dev
```
