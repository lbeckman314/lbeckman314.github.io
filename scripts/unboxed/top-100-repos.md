# GitHub's 100 most-starred repositories, sorted for Unboxed

A snapshot from 2026-11-28 of which of GitHub's most-starred repositories make a
good Unboxed demo. The groups and draft recipes are judgments from each repo's
description, not test results: only TheAlgorithms/Python and Oh My Zsh were
run, and both are on the shelf (`public/unboxed/play/catalog.js`). Size is
GitHub's repository size, including history.

**What it means:** few of the top 100 are programs to try in a terminal. Most
are lists and courses, AI tools that need an API key, or software too large or
heavy for an emulated CPU. That is why the shelf is built from popular
command-line tools instead of from this list.

To refresh it:

```sh
gh api -X GET search/repositories -f q='stars:>30000' -f sort=stars \
  -f order=desc -f per_page=100 \
  --jq '.items[] | [.full_name, .stargazers_count, (.language // "-"), (.size/1024|floor)] | @tsv'
```

| Group | Count |
| --- | ---: |
| Good demo today | 3 |
| Possible with work | 12 |
| AI agents and tools needing API keys | 12 |
| Lists, books, courses and prompt/skill collections | 42 |
| Not feasible | 31 |

## Good demo today (3)

Runs in the guest with packages; a recipe is enough.

| # | Repository | Stars | Language | Size | Notes / draft recipe |
| ---: | --- | ---: | --- | ---: | --- |
| 25 | [TheAlgorithms/Python](https://github.com/TheAlgorithms/Python) | 226k | Python | 17 MB | sudo apk add python3; python3 sorts/quick_sort.py (in the catalog; fetches only sorts/ and searches/, 83 files). |
| 42 | [ohmyzsh/ohmyzsh](https://github.com/ohmyzsh/ohmyzsh) | 190k | Shell | 14 MB | sudo apk add zsh; point ~/.zshrc at the repo; exec zsh |
| 86 | [krahets/hello-algo](https://github.com/krahets/hello-algo) | 132k | Python | 1133 MB | sudo apk add python3; python3 codes/python/chapter_sorting/quick_sort.py (fetch only codes/python: the full repo is over 1 GB). Not in the catalog yet: jsDelivr refuses repos this large, so it depends on the GitHub API path. |

## Possible with work (12)

Needs a network for package installs, a prebuilt image, or a page preview instead of a terminal.

| # | Repository | Stars | Language | Size | Notes / draft recipe |
| ---: | --- | ---: | --- | ---: | --- |
| 22 | [react/react](https://github.com/react/react) | 252k | JavaScript | 1130 MB | sudo apk add nodejs npm; npm i react react-dom; node -e "…renderToString…" (needs a network for npm). |
| 26 | [vuejs/vue](https://github.com/vuejs/vue) | 212k | TypeScript | 31 MB | Library: npm install and a small script (needs a network). |
| 30 | [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | 211k | Python | 63 MB | sudo apk add yt-dlp; but every download goes through your proxy (abuse, bandwidth). |
| 36 | [microsoft/markitdown](https://github.com/microsoft/markitdown) | 198k | Python | 5 MB | pip install markitdown; its dependencies include native wheels that may not exist for musl/aarch64. |
| 37 | [trekhleb/javascript-algorithms](https://github.com/trekhleb/javascript-algorithms) | 196k | JavaScript | 14 MB | sudo apk add nodejs; tests need npm install of jest (network, slow). |
| 40 | [ultraworkers/claw-code](https://github.com/ultraworkers/claw-code) | 194k | Rust | 26 MB | Rust; compiling in the guest is too slow, needs a prebuilt binary. |
| 51 | [twbs/bootstrap](https://github.com/twbs/bootstrap) | 175k | JavaScript | 325 MB | Needs a page preview, not a terminal (vm.fetch into an iframe). |
| 66 | [github/spec-kit](https://github.com/github/spec-kit) | 152k | Python | 23 MB | A CLI (specify) installed with pip/uv; needs a network. |
| 79 | [ytdl-org/youtube-dl](https://github.com/ytdl-org/youtube-dl) | 141k | Python | 63 MB | Same as yt-dlp. |
| 81 | [golang/go](https://github.com/golang/go) | 139k | Go | 467 MB | sudo apk add go; go run hello.go works but compiling is slow under emulation. |
| 90 | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | 129k | TypeScript | 74 MB | npx shadcn init in a project; needs a network. |
| 98 | [nodejs/node](https://github.com/nodejs/node) | 123k | JavaScript | 1667 MB | The runtime itself is an Alpine package; building this repo is far too slow. |

## AI agents and tools needing API keys (12)

The CLI could run, but does nothing useful without an LLM key and a network to reach its API.

| # | Repository | Stars | Language | Size | Notes / draft recipe |
| ---: | --- | ---: | --- | ---: | --- |
| 4 | [morluto/rea](https://github.com/morluto/rea) | 481k | TypeScript | 231 MB | Agent CLI; needs an LLM API key and network. |
| 17 | [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) | 288k | TypeScript | 414 MB | Needs an LLM API key. |
| 19 | [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 266k | Python | 1534 MB | Needs an LLM API key. |
| 24 | [anomalyco/opencode](https://github.com/anomalyco/opencode) | 229k | TypeScript | 760 MB | Needs an LLM API key. |
| 61 | [anthropics/claude-code](https://github.com/anthropics/claude-code) | 157k | TypeScript | 35 MB | CLI needs an API key and a network. |
| 65 | [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) | 154k | Python | 37 MB | Likely needs an LLM; Python. |
| 67 | [langchain-ai/langchain](https://github.com/langchain-ai/langchain) | 150k | Python | 627 MB | Library; real demos need a model API key. |
| 77 | [garrytan/gstack](https://github.com/garrytan/gstack) | 142k | TypeScript | 282 MB | Claude Code setup. |
| 82 | [openai/codex](https://github.com/openai/codex) | 136k | Rust | 761 MB | Needs an API key. |
| 95 | [earendil-works/pi](https://github.com/earendil-works/pi) | 124k | TypeScript | 121 MB | Needs an API key. |
| 97 | [TauricResearch/TradingAgents](https://github.com/TauricResearch/TradingAgents) | 123k | TypeScript | 11 MB | Needs API keys. |
| 99 | [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 123k | Go | 22 MB | Proxy for coding agents. |

## Lists, books, courses and prompt/skill collections (42)

Nothing to run; browsing the files already works in the playground.

| # | Repository | Stars | Language | Size | Notes / draft recipe |
| ---: | --- | ---: | --- | ---: | --- |
| 1 | [codecrafters-io/build-your-own-x](https://github.com/codecrafters-io/build-your-own-x) | 566k | Markdown | 1 MB |  |
| 2 | [sindresorhus/awesome](https://github.com/sindresorhus/awesome) | 544k | - | 1 MB |  |
| 3 | [public-apis/public-apis](https://github.com/public-apis/public-apis) | 501k | Python | 19 MB |  |
| 6 | [EbookFoundation/free-programming-books](https://github.com/EbookFoundation/free-programming-books) | 402k | Python | 21 MB |  |
| 8 | [donnemartin/system-design-primer](https://github.com/donnemartin/system-design-primer) | 379k | Python | 11 MB |  |
| 9 | [nilbuild/developer-roadmap](https://github.com/nilbuild/developer-roadmap) | 372k | TypeScript | 357 MB |  |
| 10 | [jwasham/coding-interview-university](https://github.com/jwasham/coding-interview-university) | 365k | - | 24 MB |  |
| 11 | [awesome-selfhosted/awesome-selfhosted](https://github.com/awesome-selfhosted/awesome-selfhosted) | 341k | - | 17 MB |  |
| 12 | [vinta/awesome-python](https://github.com/vinta/awesome-python) | 337k | Python | 6 MB |  |
| 13 | [mattpocock/skills](https://github.com/mattpocock/skills) | 334k | Shell | 2 MB | Agent skill files (Markdown). |
| 14 | [obra/superpowers](https://github.com/obra/superpowers) | 328k | Shell | 8 MB | Agent skill files. |
| 15 | [affaan-m/ECC](https://github.com/affaan-m/ECC) | 311k | JavaScript | 62 MB | Agent configuration and skills. |
| 16 | [practical-tutorials/project-based-learning](https://github.com/practical-tutorials/project-based-learning) | 290k | Python | 0 MB |  |
| 18 | [996icu/996.ICU](https://github.com/996icu/996.ICU) | 277k | - | 184 MB |  |
| 20 | [trimstray/the-book-of-secret-knowledge](https://github.com/trimstray/the-book-of-secret-knowledge) | 261k | - | 1 MB |  |
| 23 | [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | 236k | - | 0 MB | A single CLAUDE.md. |
| 29 | [ossu/computer-science](https://github.com/ossu/computer-science) | 211k | HTML | 1 MB |  |
| 31 | [DigitalPlatDev/FreeDomain](https://github.com/DigitalPlatDev/FreeDomain) | 209k | Markdown | 1 MB |  |
| 33 | [anthropics/skills](https://github.com/anthropics/skills) | 201k | Python | 5 MB |  |
| 35 | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | 200k | JavaScript | 12 MB | Agent prompt/skill. |
| 38 | [avelino/awesome-go](https://github.com/avelino/awesome-go) | 196k | Go | 13 MB |  |
| 41 | [521xueweihan/HelloGitHub](https://github.com/521xueweihan/HelloGitHub) | 191k | Python | 12 MB |  |
| 45 | [jackfrued/Python-100-Days](https://github.com/jackfrued/Python-100-Days) | 188k | Jupyter Notebook | 396 MB | Tutorial (some scripts runnable with python3). |
| 46 | [CyC2018/CS-Notes](https://github.com/CyC2018/CS-Notes) | 186k | JavaScript | 254 MB |  |
| 47 | [getify/You-Dont-Know-JS](https://github.com/getify/You-Dont-Know-JS) | 184k | - | 14 MB |  |
| 49 | [f/prompts.chat](https://github.com/f/prompts.chat) | 178k | MDX | 1013 MB |  |
| 50 | [github/gitignore](https://github.com/github/gitignore) | 176k | - | 3 MB |  |
| 52 | [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents) | 170k | Shell | 5 MB |  |
| 55 | [jlevy/the-art-of-command-line](https://github.com/jlevy/the-art-of-command-line) | 162k | - | 2 MB | A good companion: its commands can be tried in the shell. |
| 59 | [Snailclimb/JavaGuide](https://github.com/Snailclimb/JavaGuide) | 159k | JavaScript | 179 MB |  |
| 64 | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 155k | Python | 8 MB |  |
| 69 | [airbnb/javascript](https://github.com/airbnb/javascript) | 148k | JavaScript | 3 MB | Style guide. |
| 71 | [Shubhamsaboo/awesome-llm-apps](https://github.com/Shubhamsaboo/awesome-llm-apps) | 145k | Python | 217 MB | Collection; apps need keys. |
| 72 | [x1xhlol/system-prompts-and-models-of-ai-tools](https://github.com/x1xhlol/system-prompts-and-models-of-ai-tools) | 144k | - | 1 MB |  |
| 73 | [iptv-org/iptv](https://github.com/iptv-org/iptv) | 144k | TypeScript | 1407 MB | Playlists; streaming isn't possible. |
| 74 | [ripienaar/free-for-dev](https://github.com/ripienaar/free-for-dev) | 143k | HTML | 11 MB |  |
| 75 | [yangshun/tech-interview-handbook](https://github.com/yangshun/tech-interview-handbook) | 143k | TypeScript | 32 MB |  |
| 85 | [labuladong/fucking-algorithm](https://github.com/labuladong/fucking-algorithm) | 136k | Markdown | 122 MB |  |
| 88 | [Chalarangelo/30-seconds-of-code](https://github.com/Chalarangelo/30-seconds-of-code) | 129k | JavaScript | 725 MB |  |
| 89 | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 129k | - | 2 MB |  |
| 93 | [Hack-with-Github/Awesome-Hacking](https://github.com/Hack-with-Github/Awesome-Hacking) | 126k | - | 1 MB |  |
| 94 | [microsoft/generative-ai-for-beginners](https://github.com/microsoft/generative-ai-for-beginners) | 124k | Jupyter Notebook | 6495 MB | Notebooks needing keys. |

## Not feasible (31)

Too large, too CPU- or GPU-heavy, desktop/mobile/Windows-only, or a multi-service web app.

| # | Repository | Stars | Language | Size | Notes / draft recipe |
| ---: | --- | ---: | --- | ---: | --- |
| 5 | [freeCodeCamp/freeCodeCamp](https://github.com/freeCodeCamp/freeCodeCamp) | 459k | TypeScript | 572 MB | Large multi-service web platform. |
| 7 | [openclaw/openclaw](https://github.com/openclaw/openclaw) | 395k | TypeScript | 17988 MB | 18 GB repository; AI agent needing keys. |
| 21 | [torvalds/linux](https://github.com/torvalds/linux) | 256k | C | 6329 MB | 6 GB repository; building a kernel in the guest is far too slow. |
| 27 | [n8n-io/n8n](https://github.com/n8n-io/n8n) | 212k | TypeScript | 882 MB | Web app server with a browser UI; heavy Node install. |
| 28 | [firecrawl/firecrawl](https://github.com/firecrawl/firecrawl) | 211k | TypeScript | 192 MB | Multi-service API platform. |
| 32 | [tensorflow/tensorflow](https://github.com/tensorflow/tensorflow) | 201k | C++ | 1418 MB | ML framework; too heavy. |
| 34 | [massgravel/Microsoft-Activation-Scripts](https://github.com/massgravel/Microsoft-Activation-Scripts) | 201k | Batchfile | 13 MB | Windows-only; excluded on purpose. |
| 39 | [microsoft/vscode](https://github.com/microsoft/vscode) | 195k | TypeScript | 1767 MB | Desktop app. |
| 43 | [ollama/ollama](https://github.com/ollama/ollama) | 188k | Go | 95 MB | Models are gigabytes; inference far too slow. |
| 44 | [Significant-Gravitas/AutoGPT](https://github.com/Significant-Gravitas/AutoGPT) | 188k | Python | 672 MB | Multi-service app; needs keys. |
| 48 | [flutter/flutter](https://github.com/flutter/flutter) | 181k | Dart | 462 MB | Mobile/desktop SDK. |
| 53 | [huggingface/transformers](https://github.com/huggingface/transformers) | 169k | Python | 569 MB | Needs PyTorch and models. |
| 54 | [AUTOMATIC1111/stable-diffusion-webui](https://github.com/AUTOMATIC1111/stable-diffusion-webui) | 165k | Python | 35 MB | GPU, models. |
| 56 | [langgenius/dify](https://github.com/langgenius/dify) | 162k | Python | 743 MB | Multi-service app. |
| 57 | [clash-verge-rev/clash-verge-rev](https://github.com/clash-verge-rev/clash-verge-rev) | 161k | TypeScript | 88 MB | Desktop GUI. |
| 58 | [open-webui/open-webui](https://github.com/open-webui/open-webui) | 159k | Svelte | 703 MB | Web app with a model backend. |
| 60 | [farion1231/cc-switch](https://github.com/farion1231/cc-switch) | 157k | Rust | 121 MB | Desktop app. |
| 62 | [langflow-ai/langflow](https://github.com/langflow-ai/langflow) | 156k | Python | 1720 MB | Web app. |
| 63 | [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy) | 155k | C | 9 MB | Needs an Android device. |
| 68 | [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) | 148k | Python | 106 MB | GPU, models. |
| 70 | [harry0703/MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | 146k | Python | 529 MB | Video generation; models and APIs. |
| 76 | [vercel/next.js](https://github.com/vercel/next.js) | 143k | JavaScript | 2586 MB | Heavy install, and needs a browser preview. |
| 78 | [stablyai/orca](https://github.com/stablyai/orca) | 142k | TypeScript | 3656 MB | 3.6 GB repository; agents needing keys. |
| 80 | [microsoft/PowerToys](https://github.com/microsoft/PowerToys) | 141k | C | 586 MB | Windows only. |
| 83 | [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) | 136k | C++ | 509 MB | CPU inference far too slow; building C++ in the guest is too slow. |
| 84 | [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | 136k | TypeScript | 107 MB | Web app. |
| 87 | [rustdesk/rustdesk](https://github.com/rustdesk/rustdesk) | 131k | Rust | 88 MB | Desktop app. |
| 91 | [kubernetes/kubernetes](https://github.com/kubernetes/kubernetes) | 129k | Go | 1531 MB | Cluster software. |
| 92 | [react/react-native](https://github.com/react/react-native) | 127k | C++ | 980 MB | Mobile. |
| 96 | [electron/electron](https://github.com/electron/electron) | 124k | C++ | 232 MB | Desktop runtime. |
| 100 | [rust-lang/rust](https://github.com/rust-lang/rust) | 122k | Rust | 1039 MB | Building the compiler is far too slow. |
