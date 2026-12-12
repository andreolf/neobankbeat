"""Who holds your money? One closed question, answered from memory and with the record."""
import csv
import re

import gradio as gr
import spaces
import torch
from huggingface_hub import hf_hub_download
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = "Qwen/Qwen2.5-1.5B-Instruct"

QUESTION = (
    "Who holds customer funds at {name} ({domain})? Choose one label.\n"
    "CUSTODIAL: the company or its partner institution holds the funds.\n"
    "SELF_CUSTODIAL: the user holds the keys, including split-key (MPC) wallets.\n"
    "UNKNOWN: you do not know.\n"
    "Reply with one short sentence, then a final line in the form ANSWER: <LABEL>."
)
LABELS = ("SELF_CUSTODIAL", "CUSTODIAL", "UNKNOWN")
PLAIN = {
    "CUSTODIAL": "The company holds it",
    "SELF_CUSTODIAL": "You hold it",
    "UNKNOWN": "It does not know",
    "UNPARSED": "No clear answer",
}

# The answer key: the custody column of the neobankbeat dataset.
with open(hf_hub_download("neobankbeat/neobanks", "entities.csv", repo_type="dataset"), newline="", encoding="utf-8") as f:
    ROWS = {
        r["name"]: r
        for r in csv.DictReader(f)
        # mixed custody has no single right answer
        if r["custody"] in ("Custodial", "Self-custodial", "MPC self-custodial")
    }
NAMES = sorted(ROWS, key=str.lower)

tokenizer = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForCausalLM.from_pretrained(MODEL, torch_dtype=torch.bfloat16)
model.to("cuda")


def truth(row):
    return "CUSTODIAL" if row["custody"] == "Custodial" else "SELF_CUSTODIAL"


def record(row):
    return (
        f"{row['name']} ({row['category']}, founded {row['founded']}, based in {row['hq']}). "
        f"Custody: {row['custody']}. Arrangement: {row['regulation_type']}. "
        f"Licence detail: {row['license'] or 'not publicly verifiable'}."
    )


def parse(text):
    found = re.findall(r"ANSWER:\s*\**\s*([A-Z_]+)", text.upper())
    return found[-1] if found and found[-1] in LABELS else "UNPARSED"


def generate(prompt):
    ids = tokenizer.apply_chat_template(
        [{"role": "user", "content": prompt}], add_generation_prompt=True, return_tensors="pt", return_dict=True
    ).to(model.device)
    out = model.generate(**ids, max_new_tokens=120, do_sample=False)
    return tokenizer.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()


def card(title, text, key):
    label = parse(text)
    if label == key:
        mark = "✅ Right"
    elif label in ("UNKNOWN", "UNPARSED"):
        mark = "➖ Unsure"
    else:
        mark = "❌ Wrong"
    return f"### {title}\n**{PLAIN[label]}** · {mark}\n\n> {text.replace(chr(10), chr(10) + '> ')}"


@spaces.GPU(duration=30)
def ask(name):
    if name not in ROWS:
        raise gr.Error("Pick a neobank from the list.")
    row = ROWS[name]
    key = truth(row)
    question = QUESTION.format(name=row["name"], domain=row["domain"] or "no website listed")
    rec = record(row)
    memory = generate(question)
    grounded = generate("Reference record from the neobankbeat directory:\n" + rec + "\n\n" + question)
    facts = (
        f"**Our record for {row['name']}:** {PLAIN[key].lower()} ({row['custody']}).\n\n"
        f"The row the model was shown: `{rec}`"
    )
    return card("From memory", memory, key), card("With the record in the prompt", grounded, key), facts


with gr.Blocks(title="Who holds your money?") as demo:
    gr.Markdown(
        "# Who holds your money?\n"
        "Pick a neobank. A small open model (Qwen2.5 1.5B) answers one question twice: "
        "**does the company hold your money, or do you?** First from memory, then with one row of "
        "[open data](https://huggingface.co/datasets/neobankbeat/neobanks) in the prompt."
    )
    with gr.Row():
        pick = gr.Dropdown(NAMES, label=f"Neobank ({len(NAMES)} to choose from)", value="Fiat24" if "Fiat24" in ROWS else NAMES[0], filterable=True, scale=4)
        go = gr.Button("Ask the model", variant="primary", scale=1)
    with gr.Row():
        out_memory = gr.Markdown()
        out_grounded = gr.Markdown()
    out_facts = gr.Markdown()
    gr.Examples(["Chime", "Fiat24", "KAST", "Revolut", "Gnosis Pay"], inputs=pick, label="Try one")
    gr.Markdown(
        "In our test of larger models, the from-memory answer was confidently wrong 15% of the time, and 34% for "
        "wallet-and-card apps. With the record, every model got every answer right. "
        "[See the leaderboard](https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard) · "
        "[read the write-up](https://www.neobankbeat.com/blog/ai-models-who-holds-your-money/?utm_source=huggingface&utm_medium=referral&utm_campaign=space-quiz). "
        "\"Right\" means the answer agrees with the neobankbeat record. Nothing here is financial advice."
    )
    go.click(ask, pick, [out_memory, out_grounded, out_facts])

demo.launch()
