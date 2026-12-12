---
title: Who holds your money?
emoji: 🔑
colorFrom: blue
colorTo: yellow
sdk: gradio
sdk_version: 6.33.0
python_version: 3.12.12
app_file: app.py
pinned: true
license: mit
short_description: Ask a small model who holds your money at a neobank
datasets:
  - neobankbeat/neobanks
models:
  - Qwen/Qwen2.5-1.5B-Instruct
---

Pick a neobank. A small open model answers one question twice: does the company
hold your money, or do you? First from memory, then with one row of the
[neobankbeat dataset](https://huggingface.co/datasets/neobankbeat/neobanks) in
the prompt.

- Leaderboard: [andreolf/who-holds-your-money-leaderboard](https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard)
- Write-up: [neobankbeat.com](https://www.neobankbeat.com/blog/ai-models-who-holds-your-money/?utm_source=huggingface&utm_medium=referral&utm_campaign=space-quiz)
