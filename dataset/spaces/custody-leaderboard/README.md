---
title: Neobank facts, model leaderboard
emoji: 🏦
colorFrom: blue
colorTo: gray
sdk: static
pinned: true
license: mit
short_description: What AI models know about neobanks, in three questions
datasets:
  - neobankbeat/neobanks
---

A leaderboard for three questions, each asked from memory about 60 neobanks:
who holds customer funds, whether it is a licensed bank, and which country it
is based in.

- Answer key: [neobankbeat/neobanks](https://huggingface.co/datasets/neobankbeat/neobanks)
- Run the questions on another model: [Neobank facts on Kaggle Benchmarks](https://www.kaggle.com/benchmarks/neobankbeat/neobank-facts)
- Write-up: [neobankbeat.com](https://www.neobankbeat.com/blog/ai-models-who-holds-your-money/?utm_source=huggingface&utm_medium=referral&utm_campaign=space-leaderboard)

Results live in the `TASKS` object in `index.html`, one list per question.
