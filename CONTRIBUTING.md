# Contributing

```sh
uv sync && uv run pytest           # the model
cd web && npm ci && npm run dev    # the page
```

Before a pull request: `uv run ruff format . && uv run ruff check . && uv run mypy sayl`, and in `web`: `npm run lint
&& npm test && npm run build && npm run e2e`.

Two rules are kept here.

1. **The page and the paper agree.** The solver is written twice, in Python and in TypeScript. A change to one is a
   change to both, and `web/test/flood.test.ts` holds them together.
2. **A number that is claimed is a number that can be made again.** Say which command makes it, and what it does not show.

Most wanted: someone who has seen a flood at Nuweiba and can say how high the water stood, and where. A photograph with a
place and a date is worth more than any improvement to the code.
