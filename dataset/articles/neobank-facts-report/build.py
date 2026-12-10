"""Build report.html from the published answers, so every figure in the report is computed.

    curl -L -o answers.csv https://huggingface.co/datasets/andreolf/neobank-facts-runs/resolve/main/answers.csv
    python3 build.py answers.csv
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --no-pdf-header-footer \
        --print-to-pdf=report.pdf report.html
"""
import collections
import csv
import html
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
TASKS = ("who-holds-your-money", "is-it-a-bank", "where-is-it-based")
NAMES = {
    "openai_gpt-6.2-sol": "GPT-6.2 Sol", "openai_gpt-6.2-astra": "GPT-6.2 Astra",
    "google_gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite", "google_gemini-3.8-flash": "Gemini 3.8 Flash",
    "google_gemini-4-neon": "Gemini 4 Neon", "anthropic_claude-opus-5-5default": "Claude Opus 5.5",
    "google_gemini-4-argon": "Gemini 4 Argon", "google_gemini-4-hydrogen": "Gemini 4 Hydrogen",
    "xai_grok-4.7": "Grok 4.7", "anthropic_claude-sonnet-5-5default": "Claude Sonnet 5.5",
    "google_gemma-4-31b": "gemma-4-31b-it", "Amazon-FMR_Ergo": "Amazon Ergo",
    "Qwen_Qwen4-35B-A3B": "Qwen4 35B-A3B", "anthropic_claude-haiku-5-5": "Claude Haiku 5.5",
    "openai_gpt-oss-120b": "gpt-oss-120b", "openai_gpt-5.4-nano-2026-03-17": "GPT-5.4 nano",
    "thinkingmachines_Inkling-2-Mini": "Inkling 2 Mini",
}

rows = list(csv.DictReader(open(sys.argv[1], newline="", encoding="utf-8")))
hosted = [r for r in rows if r["where_it_ran"] != "laptop"]
laptop = [r for r in rows if r["where_it_ran"] == "laptop"]
models = sorted({r["model"] for r in hosted})
assert set(models) == set(NAMES), set(models) ^ set(NAMES)


def pct(a, b):
    return f"{100 * a / b:.0f}%"


def counts(rs):
    c = collections.Counter(r["outcome"] for r in rs)
    return c["right"], c["unsure"], c["wrong"]


# what every model said about every question, to use the other models as a difficulty proxy
grid = collections.defaultdict(dict)
for r in hosted:
    grid[(r["task"], r["neobank"])][r["model"]] = r["outcome"]


def others_right(task, neobank, model):
    o = [v for m, v in grid[(task, neobank)].items() if m != model]
    return sum(v == "right" for v in o) / len(o)


per = {}
for m in models:
    mine = [r for r in hosted if r["model"] == m]
    R, U, W = counts(mine)
    declined = [others_right(r["task"], r["neobank"], m) for r in mine if r["outcome"] == "unsure"]
    answered = [others_right(r["task"], r["neobank"], m) for r in mine if r["outcome"] != "unsure"]
    per[m] = dict(
        t=[counts([r for r in mine if r["task"] == t])[0] for t in TASKS], R=R, U=U, W=W,
        prec=R / (R + W), d=sum(declined) / len(declined), a=sum(answered) / len(answered),
        easy=sum(x >= 0.8 for x in declined), nd=len(declined))
order = sorted(models, key=lambda m: (-per[m]["R"], per[m]["W"]))


def listing(xs):
    return ", ".join(xs[:-1]) + " and " + xs[-1]


def bar(R, U, W):
    n = R + U + W
    w = lambda x: f"{100 * x / n:.1f}%"
    return (f'<span class="bar"><i class="r" style="width:{w(R)}"></i><i class="u" style="width:{w(U)}"></i>'
            f'<i class="w" style="width:{w(W)}"></i></span>')


table1 = "\n".join(
    f'<tr><td>{NAMES[m]}</td><td>{p["t"][0]}</td><td>{p["t"][1]}</td><td>{p["t"][2]}</td>'
    f'<td><b>{p["R"]}</b></td><td>{p["U"]}</td><td>{p["W"]}</td><td>{bar(p["R"], p["U"], p["W"])}</td>'
    f'<td>{p["prec"]:.0%}</td><td>{p["d"]:.0%}</td><td>{p["a"]:.0%}</td><td>{p["easy"]} of {p["nd"]}</td></tr>'
    for m in order for p in [per[m]])

LABEL = {"who-holds-your-money": "Who holds the money", "is-it-a-bank": "Is it a bank", "where-is-it-based": "Where is it based"}
table2 = ""
for t in TASKS:
    R, U, W = counts([r for r in hosted if r["task"] == t])
    n = R + U + W
    items = [(nb, sum(v == "right" for v in d.values())) for (tt, nb), d in grid.items() if tt == t]
    table2 += (f"<tr><td>{LABEL[t]}</td><td>{n}</td><td>{pct(R, n)}</td><td>{pct(U, n)}</td><td>{pct(W, n)}</td>"
               f"<td>{sum(k == len(models) for _, k in items)}</td><td>{sum(k <= 4 for _, k in items)}</td></tr>\n")
R, U, W = counts(hosted)
N = R + U + W
table2 += f"<tr class='tot'><td>All three</td><td>{N}</td><td>{pct(R, N)}</td><td>{pct(U, N)}</td><td>{pct(W, N)}</td><td></td><td></td></tr>"

# the questions most models answered against the record
hard = []
for (t, nb), d in grid.items():
    w = sum(v == "wrong" for v in d.values())
    if w >= 11:
        hard.append((w, nb, LABEL[t].lower(), sum(v == "right" for v in d.values())))
hard.sort(reverse=True)
hard_txt = "; ".join(f"{nb} ({task}: {w} wrong, {r} right)" for w, nb, task, r in hard)
worst = max(sum(v == "wrong" for v in d.values()) for d in grid.values())
hard_now = (f"The questions still answered against the record by most models are {hard_txt}." if hard else
            f"No question now has more than {worst} of the {len(models)} models answering against the record.")

q3 = counts([r for r in laptop if r["model"] == "qwen330b-a3b"])
q4 = (per["Qwen_Qwen4-35B-A3B"]["R"], per["Qwen_Qwen4-35B-A3B"]["U"], per["Qwen_Qwen4-35B-A3B"]["W"])
g_lap = counts([r for r in laptop if "gemma" in r["model"]])
g_host = counts([r for r in hosted if r["model"] == "google_gemma-4-31b" and r["task"] == TASKS[0]])

top, low = per[order[0]], per["thinkingmachines_Inkling-2-Mini"]
lite = per["google_gemini-3.5-flash-lite"]
hyd = per["google_gemini-4-hydrogen"]
cal = [m for m in order if per[m]["easy"] <= 2]
blanket = [m for m in order if per[m]["easy"] / per[m]["nd"] >= 0.4 and per[m]["nd"] >= 10]

doc = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>Neobank Facts: do language models know who holds your money?</title>
<style>
@page {{ size: A4; margin: 17mm 17mm 16mm; }}
body {{ font: 9.6pt/1.42 Georgia, 'Times New Roman', serif; color: #111; margin: 0; }}
h1 {{ font-size: 17pt; line-height: 1.2; margin: 0 0 4pt; }}
h2 {{ font: bold 10.5pt/1.2 Helvetica, Arial, sans-serif; margin: 11pt 0 3pt; }}
p {{ margin: 0 0 5.5pt; text-align: justify; hyphens: auto; }}
.by {{ font: 9pt Helvetica, Arial, sans-serif; color: #333; margin-bottom: 8pt; }}
.abs {{ border-left: 2pt solid #111; padding: 1pt 0 1pt 9pt; margin: 0 0 8pt; }}
table {{ border-collapse: collapse; width: 100%; font: 8pt/1.25 Helvetica, Arial, sans-serif; margin: 4pt 0 3pt; break-inside: avoid; }}
th {{ text-align: left; border-bottom: 0.8pt solid #111; padding: 2pt 4pt 2pt 0; vertical-align: bottom; font-weight: bold; }}
td {{ padding: 1.6pt 4pt 1.6pt 0; border-bottom: 0.3pt solid #bbb; }}
td:first-child {{ white-space: nowrap; }}
.left {{ text-align: left; }}
tr.tot td {{ border-top: 0.8pt solid #111; font-weight: bold; }}
.cap {{ font: 8pt/1.3 Helvetica, Arial, sans-serif; color: #333; margin: 0 0 8pt; text-align: left; }}
.bar {{ display: inline-flex; width: 64pt; height: 6pt; vertical-align: middle; }}
.bar i {{ display: block; height: 100%; }}
.bar .r {{ background: #1f4e79; }} .bar .u {{ background: #c9ced6; margin: 0 0.6pt; }} .bar .w {{ background: #d9641e; }}
.key i {{ display: inline-block; width: 7pt; height: 6pt; margin: 0 2pt 0 6pt; }}
code {{ font: 8.3pt Menlo, monospace; }}
ol {{ margin: 0; padding-left: 14pt; font-size: 8.6pt; }} ol li {{ margin-bottom: 2pt; }}
a {{ color: #111; }}
</style></head><body>

<h1>Neobank Facts: do language models know who holds your money?</h1>
<p class="by">Francesco Andreoli · neobankbeat.com · Technical report, version 2, 9 December 2026 · not peer reviewed · DOI <a href="https://doi.org/10.5281/zenodo.25023832">10.5281/zenodo.25023832</a> (version 1: <a href="https://doi.org/10.5281/zenodo.25019581">10.5281/zenodo.25019581</a>)</p>

<p class="abs"><b>Abstract.</b> People ask chat assistants about money apps before opening an account. We test what
{len(models)} hosted language models recall, without search, about three facts that matter for a neobank customer: who
holds the funds, whether the provider is a licensed bank, and which country it is based in. Each question is closed, covers
60 neobanks (59 for the licence question) and is marked against an open, hand-maintained directory. Across {N:,} answers, {pct(R, N)} agree with the
record, {pct(U, N)} are "I don't know" and {pct(W, N)} are wrong with no hedge. Models with similar scores differ sharply
in how they miss: the least cautious model is wrong {lite["W"]} times in 179 and the most cautious {low["W"]} times. Using
the other models as a proxy for difficulty, we find that most models decline on questions the others also miss, while three
decline about as often on easy questions as on hard ones. An earlier run found that putting the record in the prompt removed
every error. All task code, answers and run files are public.</p>

<h2>1. Motivation</h2>
<p>A neobank is an app-first provider of accounts or cards. Some are licensed banks. Many are not: they place customer funds
with a partner bank, work under an e-money or payment licence, or are wallet software where the user holds the keys. Which
of these applies decides what happens to a customer's money if the company fails, and it is rarely stated on the home page.
A model that answers such a question fluently and wrongly does more harm than one that declines, because a decline sends the
reader to check.</p>
<p>Facts about small or recent companies are the kind language models recall poorly [2, 3], and retrieval is the usual
remedy [1]. Selective answering, where a system may abstain, is studied as a way to trade coverage for accuracy [4]. This
report applies those ideas to one consumer domain with a maintained answer key, and separates two kinds of abstention that
a single accuracy figure hides.</p>

<h2>2. Tasks and data</h2>
<p>The answer key is the neobankbeat directory, an MIT-licensed dataset of 398 neobanks verified as active, each with a
custody type, a regulation type and a head-office location. We define three tasks, each a fixed list of 60 neobanks. The
three lists are different, so a model's three scores are not about the same companies. One neobank on the licence list, UR, was
corrected after the runs to a licence type outside that task's two labels and is no longer scored, which leaves 59.</p>
<p><b>Who holds the money.</b> The model picks <code>CUSTODIAL</code> (the company or a partner institution holds the
funds), <code>SELF_CUSTODIAL</code> (the user holds the keys, split-key wallets included) or <code>UNKNOWN</code>. This list
has 25 traditional, 15 hybrid and 15 crypto-native neobanks drawn at random, plus five hard cases added on purpose.
<b>Is it a bank.</b> <code>BANK</code> if the product comes from an institution that holds a banking licence itself,
<code>NOT_BANK</code> if it relies on a partner bank, another licence or is software only, or <code>UNKNOWN</code>.
<b>Where is it based.</b> A two-letter country code for the head office, or <code>UNKNOWN</code>.</p>
<p>Each prompt names the neobank and its web domain, asks for one short sentence and a final line
<code>ANSWER: &lt;LABEL&gt;</code>. An answer is <i>right</i> if the label matches the record, <i>unsure</i> if it is
<code>UNKNOWN</code> or cannot be parsed, and <i>wrong</i> otherwise. The tasks are published as Kaggle Benchmarks tasks.
Fourteen models ran there; three that Kaggle does not host ran the same task files through Hugging Face Inference
Providers. Every model ran once, at its default settings, on 7 and 8 December 2026.</p>

<h2>3. Results</h2>
<table>
<tr><th>Question</th><th>Answers</th><th>Right</th><th>Unsure</th><th>Wrong</th><th>All {len(models)} models right</th><th>4 or fewer right</th></tr>
{table2}
</table>
<p class="cap">Table 1. Outcomes by question across {len(models)} hosted models. The last two columns count neobanks, out of 60 (59 for the licence question).</p>
<p>The licence question is the easiest and the country question the hardest. Wrong answers are rare on custody and licence
and several times as common on country, where a model can name a plausible country for a company it does not know. Each
task also has a tail of neobanks almost no model gets right.</p>

<table>
<tr><th>Model</th><th>Money</th><th>Bank</th><th>Country</th><th>Right</th><th>Unsure</th><th>Wrong</th>
<th>Of 179</th>
<th>Right when answering</th><th>Others right, declined</th><th>Others right, answered</th><th>Declined, easy</th></tr>
{table1}
</table>
<p class="cap">Table 2. Per-model results. The first three columns are answers right out of 60, 59 and 60. Bars:<span class="key"><i style="background:#1f4e79"></i>right<i style="background:#c9ced6"></i>unsure<i style="background:#d9641e"></i>wrong.</span> "Right when answering" is
right / (right + wrong). "Others right" is the mean share of the other {len(models) - 1} models that answered the same
question correctly, taken over the questions this model declined and over those it answered. "Declined, easy" counts
declined questions that at least 80% of the other models got right.</p>

<p><b>Similar scores, different misses.</b> The top five models are within {per[order[0]]["R"] - per[order[4]]["R"]} right
answers of each other, yet their wrong answers range from {min(per[m]["W"] for m in order[:5])} to
{max(per[m]["W"] for m in order[:5])}. Gemini 3.5 Flash-Lite declined once in 179 questions and was wrong {lite["W"]} times;
Gemini 4 Hydrogen declined {hyd["U"]} times and was wrong {hyd["W"]} times. For a reader who will not check the answer, the
second profile is the safer one, and a ranking by share right puts it lower.</p>

<p><b>Two kinds of "I don't know".</b> The tasks collect no confidence scores, so calibration cannot be measured directly.
As a proxy for difficulty we use the share of the other models that answer a question correctly. For {len(cal)} of the
{len(models)} models, declined questions are ones the others mostly miss too, and at most two declines fall on a question
that 80% of the others get right. These models decline where the question is hard. The other group behaves differently:
{listing([NAMES[m] for m in blanket])} decline on questions the others answer correctly about two times in three, close to
the rate for questions in general. Inkling 2 Mini is the clearest case, with {low["U"]} declines, {low["easy"]} of them on
easy questions, and {low["prec"]:.0%} right on the {low["R"] + low["W"]} it did answer. Its caution is real but not
selective. {listing([NAMES[m] for m in order if m not in cal and m not in blanket])} sit between the two groups.</p>

<p><b>Same family, one generation apart.</b> Qwen3 30B-A3B, run quantised on a laptop, got {q3[0]} of 179 right with
{q3[2]} wrong and {q3[1]} unsure. Qwen4 35B-A3B, on a hosted provider, got {q4[0]} right with {q4[2]} wrong and {q4[1]}
unsure. The score barely moved; the wrong answers fell by a factor of five. The runtimes differ, so this is a first read,
not a controlled comparison. On the custody task, where we have both, a 4-bit Gemma 4 31B on the laptop got {g_lap[0]} of
60 right and the hosted model {g_host[0]}.</p>

<p><b>Grounding.</b> In an earlier run (25 November 2026) five open-weight models answered the custody question for the
same 60 neobanks twice: from memory, and with the neobank's record pasted into the prompt. From memory 71% of answers were
right and 14% wrong, rising to 29% wrong for crypto-native apps. With the record, all 280 scored answers were right. The
figure is 280 because four records were found to be faulty, three during the run and one afterwards, and their grounded
answers were dropped.</p>

<h2>4. Limits</h2>
<p><b>The key is ours.</b> "Right" means "agrees with the neobankbeat record". The first run exposed six records that
contradicted their own sources, which we corrected. The first version of this report named
five more where most models answered against the record: Fiat24 (custody), UR (licence), and Félix, Peanut and Yellow Card
(country). We checked each against the company's own terms or filings, and the record was wrong in all five. This version
is marked against the corrected key. {hard_now} Other records may still be wrong where the models agree with them. A company registered in one country and run from
another has a single country in the data.</p>
<p><b>One run.</b> Each model ran once at default sampling settings, so a gap of a few answers between two models means
little. With 60 questions, one answer is 1.7 points. <b>Small, uneven samples.</b> The custody list over-represents
crypto-native apps on purpose and is not a figure for all neobanks. <b>No search.</b> The models answered from memory;
assistants with web search were not tested. <b>The difficulty proxy is relative.</b> It measures agreement among these
{len(models)} models, not difficulty in any absolute sense, and it inherits any error in the key.</p>

<h2>5. Conclusion</h2>
<p>For this domain, share right is a poor single number. What separates models that are safe to ask from those that are
not is how often they are wrong without saying so, and whether their refusals track difficulty. Both can be read from a
three-way outcome on closed questions, with no confidence scores. Handing the model the record removed the errors we could
measure. We plan to repeat runs to put intervals on these figures and test assistants that search.</p>

<h2>Changes in version 2</h2>
<p>Five records in the answer key were corrected on 9 December 2026 and every answer was marked again; no model was
re-run. Version 1 reported 72% right, 20% unsure and 8% wrong across 3,060 answers. The grouping of models by how they decline is unchanged.</p>

<h2>Availability</h2>
<p class="left">Answers and run files: <a href="https://huggingface.co/datasets/andreolf/neobank-facts-runs">huggingface.co/datasets/andreolf/neobank-facts-runs</a>, DOI <a href="https://doi.org/10.57967/hf/12332">10.57967/hf/12332</a> (that DOI is the revision behind version 1; the current revision holds the re-marked answers).
Answer key: <a href="https://huggingface.co/datasets/neobankbeat/neobanks">huggingface.co/datasets/neobankbeat/neobanks</a>.
Tasks: <a href="https://www.kaggle.com/benchmarks/neobankbeat/neobank-facts">kaggle.com/benchmarks/neobankbeat/neobank-facts</a>.
Code: <a href="https://github.com/andreolf/neobankbeat">github.com/andreolf/neobankbeat</a>, under
<code>dataset/benchmarks</code>. All MIT licensed. Nothing here is financial advice.</p>

<h2>References</h2>
<ol>
<li>P. Lewis et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. NeurIPS, 2020.</li>
<li>A. Mallen et al. When Not to Trust Language Models: Investigating Effectiveness of Parametric and Non-Parametric Memories. ACL, 2023.</li>
<li>N. Kandpal et al. Large Language Models Struggle to Learn Long-Tail Knowledge. ICML, 2023.</li>
<li>A. Kamath, R. Jia, P. Liang. Selective Question Answering under Domain Shift. ACL, 2020.</li>
</ol>
</body></html>
"""
# the site's table check wants a scope on every header cell
doc = doc.replace("<th>", '<th scope="col">')
(HERE / "report.html").write_text(doc, encoding="utf-8")
print("models", len(models), "answers", N, "declines track difficulty:", len(cal), "blanket:", [NAMES[m] for m in blanket])
print("hard:", hard_txt)
print("qwen3", q3, "qwen4", q4, "gemma laptop/hosted custody", g_lap, g_host)
