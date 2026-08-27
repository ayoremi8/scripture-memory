# data

Files the organisers give us, and the one file we write about them.

| File | Origin | Rule |
| --- | --- | --- |
| `correctness-table.json` | Organisers | Never hand-edit. If it does not parse, fix `src/conformance/adapter.ts`, not the data. |
| `verses.json` | Generated | Moved to `src/corpus/generated/`. The app imports it, so a bundler has to be able to reach it; anything under `data/` is excluded from the deployment. |
| `gaps.json` | Ours | One entry per case we have decided not to fix, each with a reason a judge would accept. |

The placeholder contents of `correctness-table.json` and `gaps.json` exist only so the harness runs before the real files arrive. Both get emptied the moment they do.
