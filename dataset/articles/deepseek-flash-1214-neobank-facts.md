# DeepSeek's new Flash checkpoint is better at agent work. It knows the same neobank facts as the old one

*Run on 14 December 2026. Both checkpoints, same 60 neobanks, same three questions, same day. Every answer is in the [runs dataset](https://huggingface.co/datasets/andreolf/neobank-facts-runs) and the scores are on the [leaderboard](https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard).*

## TL;DR

- DeepSeek's new V4.1 Flash checkpoint, `1214`, is pitched at agents. Its own numbers show a large jump on agent benchmarks such as Terminal-Bench.
- We asked it and the October checkpoint, `1017`, three factual questions about 60 neobanks: who holds the money, is it a licensed bank, and where is it based.
- Nothing moved. `1214` got 155 of 179 answers right and 21 wrong. `1017` got 157 right and 20 wrong. A two-answer gap on one run is noise.
- Both miss the same things. Of the 21 answers `1214` got wrong, 17 are on neobanks `1017` also got wrong, 13 of them with the identical wrong answer.
- If your agent has to state facts about financial products, a better agent checkpoint does not replace giving it the record.

## Why we ran it

A new checkpoint under the same model name is easy to adopt: same API name, same price, better agent scores. The scores DeepSeek published are about doing tasks: using a terminal, calling tools, finishing multi-step work. They are vendor-reported, and we have not tried to reproduce them.

Our question is narrower. [neobankbeat](https://www.neobankbeat.com/?utm_source=huggingface&utm_medium=referral&utm_campaign=article-deepseek-1214) is an open, MIT-licensed directory of 402 verified-active neobanks, each checked against regulator registers and the company's own terms. Agents are increasingly asked the questions the directory answers: is my money held by the company or by me, is this thing actually a bank. Does a checkpoint that is better at acting also know more?

## The setup

The three tasks are the public [Neobank facts](https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard) benchmarks. Each asks one closed question about a fixed sample of 60 neobanks, giving only the name and website, and lets the model say it does not know:

1. **Who holds your money?** The company or its partner, or the user.
2. **Is it a bank?** Does it hold a banking licence in its own name. (59 questions: one sampled neobank has no single right answer here.)
3. **Where is it based?** One country.

Both checkpoints were called through Hugging Face Inference Providers, with the library's default settings, one run each. An answer is *right*, *wrong*, or *unsure* (the model said it does not know, or gave no usable answer).

## Results

| Question | Checkpoint | Right | Unsure | Wrong |
|---|---|---|---|---|
| Who holds your money? | 1214 (December) | 53 | 2 | 5 |
| | 1017 (October) | 55 | 1 | 4 |
| Is it a bank? | 1214 (December) | 57 | 0 | 2 |
| | 1017 (October) | 57 | 0 | 2 |
| Where is it based? | 1214 (December) | 45 | 1 | 14 |
| | 1017 (October) | 45 | 1 | 14 |
| **All three** | **1214 (December)** | **155** | **3** | **21** |
| | **1017 (October)** | **157** | **2** | **20** |

For context, the original September release of V4.1 Flash scored 55 right and 5 wrong on the custody question in November. Three versions of the model, three near-identical custody scores.

Both checkpoints sit near the top of the board on custody and licence. That part is good news: this is a strong model on these questions, and it stayed strong.

## The same mistakes

The more useful finding is which answers are wrong.

**Custody.** Both checkpoints call Stables and FACILE self-custodial when the company holds the funds, and both call Kontigo and Solid custodial when the user holds the keys. Those four errors are identical across checkpoints. `1214` added one: it moved 1inch Card from self-custodial (right) to custodial (wrong). Its other lost point is Exodus, where it returned an empty answer.

**Licence.** Each checkpoint has two wrong. Both say Esh Bank is not a bank. They swapped the other one: `1214` fixed Kit and broke Panacea Financial.

**Country.** 14 wrong each, and 12 of those are the same neobanks. The pattern is the one we see across the whole board: the model answers with where the customers are, not where the company is. Yellow Card becomes Nigerian, Always.bank Brazilian, Veera Indian. Web3 apps registered in places such as Gibraltar, Malta or Puerto Rico get a guess.

So the December checkpoint did not learn new facts and did not forget old ones. A handful of answers flipped in each direction, which is what you would expect from re-sampling the same knowledge.

## What this means if you build agents

None of this is a criticism of the checkpoint. It was trained to act, and nobody claimed it knew more.

But it is a reminder of what an upgrade does and does not buy. An agent that is better at using tools will carry a wrong custody answer through more steps, more smoothly. In our [earlier experiment](https://huggingface.co/blog/andreolf/we-asked-five-open-models-who-holds-your-money-at), pasting one row of the dataset into the prompt took five open models to 100% on these questions. The fix for facts is still retrieval, and it is cheap: the dataset is one file.

## Limits

- One run per checkpoint. Differences of a few answers mean nothing; only the overlap in errors is a real signal.
- 60 neobanks, weighted towards the hard cases (web3 and hybrid apps), so the scores are lower than they would be on a random sample.
- Both checkpoints were served by a single inference provider, at its default settings.
- The answer key is ours. It is checked against primary sources, and models have caught mistakes in it before. If you think a record is wrong, [tell us](https://github.com/andreolf/neobankbeat/issues/new?labels=data-fix&template=data-fix.yml).

## Try it

- Dataset: [neobankbeat/neobanks](https://huggingface.co/datasets/neobankbeat/neobanks) (MIT)
- Leaderboard: [who-holds-your-money-leaderboard](https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard)
- Raw answers: [andreolf/neobank-facts-runs](https://huggingface.co/datasets/andreolf/neobank-facts-runs)

---

## Short post

DeepSeek shipped a new V4.1 Flash checkpoint (1214) built for agents. We asked it, and the October checkpoint, the same 179 factual questions about 60 neobanks: who holds your money, is it a bank, where is it based.

December: 155 right, 21 wrong. October: 157 right, 20 wrong.

Same knowledge, same mistakes: 17 of the 21 wrong answers are on the same neobanks, mostly the country of newer web3 apps. Better at acting is not the same as knowing more. If your agent states facts about financial products, give it the record.

Write-up, scores and every raw answer: [link]
