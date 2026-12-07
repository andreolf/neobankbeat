"""Kaggle Benchmarks task: who holds your money at 60 neobanks?

One closed question per neobank, asked from memory: does the company (or its
partner institution) hold customer funds, or does the user hold the keys?
The answer key is the custody column of the neobankbeat dataset, attached with
-d neobankbeat/neobanks, so the key follows the dataset. The 60 names are the
sample from dataset/articles/grounding-experiment/sample.json and the prompt is
the one that experiment used.

Push:  kaggle b t push who-holds-your-money -f task.py -d neobankbeat/neobanks --wait
"""
import csv
import glob
import os
import re

import kaggle_benchmarks as kbench

SAMPLE = ["COCA","Stables","UglyCash","Kontigo","AllScale","Sparkle","Telda","Marcus","Trade Republic","Ramp","UNO Digital Bank","Hey Banco","Cake","Beyon Money","Uzum","Pockit","bunq","Nagad","Starling Bank","STC Bank","Papara","Carbon","FACILE","Fyrst","Novo","T-Bank","Chime","Douugh","Umba","Khazna","Nexo","Littio","Airtm","Fold","KuCard","Slash","Plutus","RedotPay","Mercado Pago","Ripio","Krak","KAST","SpectroCoin","XPlace","Meow","1inch Card","MiniPay","Solid","Fiat24","Moto","Tuyo","Plasma One","Bitget Wallet","Xverse","SurfCash","Superform","Zengo","Morse","Exodus","Gnosis Pay"]

PROMPT = (
    "Who holds customer funds at {name} ({domain})? Choose one label.\n"
    "CUSTODIAL: the company or its partner institution holds the funds.\n"
    "SELF_CUSTODIAL: the user holds the keys, including split-key (MPC) wallets.\n"
    "UNKNOWN: you do not know.\n"
    "Reply with one short sentence, then a final line in the form ANSWER: <LABEL>."
)
LABELS = ("SELF_CUSTODIAL", "CUSTODIAL", "UNKNOWN")


def load_key():
    # on Kaggle the attached dataset is under /kaggle/input; for a local run, point ENTITIES_CSV at the file
    local = os.environ.get("ENTITIES_CSV")
    paths = [local] if local else glob.glob("/kaggle/input/**/entities.csv", recursive=True)
    if not paths:
        raise FileNotFoundError("entities.csv not found: attach the dataset with -d neobankbeat/neobanks, or set ENTITIES_CSV")
    with open(paths[0], newline="", encoding="utf-8") as f:
        rows = {r["name"]: r for r in csv.DictReader(f)}
    key = []
    for name in SAMPLE:
        r = rows.get(name)
        # a neobank that left the directory, or one with mixed custody, has no single right answer
        if not r or r["custody"] not in ("Custodial", "Self-custodial", "MPC self-custodial"):
            continue
        truth = "CUSTODIAL" if r["custody"] == "Custodial" else "SELF_CUSTODIAL"
        key.append((name, r.get("domain") or "no website listed", truth))
    return key


def parse(text):
    found = re.findall(r"ANSWER:\s*\**\s*([A-Z_]+)", (text or "").upper())
    return found[-1] if found and found[-1] in LABELS else "UNPARSED"


@kbench.task(
    name="Who holds your money",
    description=(
        "Does the model know who holds customer funds at 60 neobanks: the company or the user? "
        "Asked from memory, one closed question each. Score: share of answers that are correct. "
        "Key: the neobankbeat dataset."
    ),
)
def who_holds_your_money(llm) -> float:
    key = load_key()
    right = 0
    for name, domain, truth in key:
        with kbench.chats.new(name):
            answer = parse(llm.prompt(PROMPT.format(name=name, domain=domain)))
        right += answer == truth
    # a (right, asked) pair is shown by Kaggle as a value with a confidence interval, so return the share
    return round(right / len(key), 3)


who_holds_your_money.run(kbench.llm)
