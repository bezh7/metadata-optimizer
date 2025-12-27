# Metadata Optimizer

Automated testing framework for optimizing MCP tool and GPT app metadata. Simulates multi-turn conversations to test when and how tools get invoked across multiple models without requiring a live server.

## What It Does

- **Tool Selection Testing** — Does the model pick the right tool for a given prompt?
- **Description Quality Analysis** — Do vague descriptions cause wrong/no selections?
- **Naming Collision Detection** — Do similar tool names confuse the model?
- **Parameter Extraction** — Does the model fill parameters correctly?
- **Cross-Model Consistency** — Same schema, different results on Claude vs GPT?
- **Multi-Turn Recovery** — Can continued conversation rescue a missed invocation?

## What It Doesn't Test

- Actual tool execution or server responses
- Runtime errors, auth, network issues
- Server-side logic correctness

## Installation

```bash
npm install
```

## Configuration

Create a `.env` file with your API keys:

```bash
OPENAI_API_KEY=your_openai_key
ANTHROPIC_API_KEY=your_anthropic_key
```

## Usage

### Authentication

First, authenticate with ChatGPT (for browser-based testing):

```bash
npm run auth
```

### Run Tests

```bash
npm run run:test
```

### Export Results

```bash
npm run export
```

## Project Structure

```
src/
├── index.ts           # CLI entry point
├── config.ts          # Configuration loader
├── types.ts           # TypeScript type definitions
├── agent/             # Agent simulation logic
│   ├── conversation.ts
│   ├── evaluator.ts
│   ├── simulator.ts
│   ├── summarizer.ts
│   └── types.ts
├── browser/           # Browser automation
│   ├── manager.ts
│   └── pool.ts
├── chatgpt/           # ChatGPT-specific logic
│   ├── detector.ts
│   └── page.ts
├── export/            # Result exporters
│   ├── csv.ts
│   └── json.ts
└── runner/            # Test execution
    └── executor.ts
```

## Outputs

The framework generates several output files:

- **results.json** — Full trace of all conversations with metadata
- **results.csv** — Flattened data for analysis
- **summary.md** — Human-readable report with metrics
- **optimizations.json** — Suggested description rewrites

## Failure Classification

| Class | Description |
|-------|-------------|
| `no_tool_called` | Model responded conversationally, didn't use any tool |
| `wrong_tool` | Model called a different tool than expected |
| `description_ambiguity` | Multiple tools have overlapping descriptions |
| `missing_context` | Prompt lacks info model needs to select tool |
| `parameter_confusion` | Right tool but couldn't fill required params |
| `model_limitation` | Model doesn't support tool calling well for this case |

## License

MIT
