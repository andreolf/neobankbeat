"""Kaggle Benchmarks task: is this neobank a licensed bank?

One closed question per neobank, asked from memory. The answer key is the
regulation_type column of the neobankbeat dataset, attached with -d neobankbeat/neobanks,
so the key follows the dataset. The 60 names are a fixed sample drawn with
seed 2026: 30 recorded as a licensed bank and 30 recorded as partner-bank, e-money, payment, crypto-licensed or self-custodial software.

Push:  kaggle b t push is-it-a-bank -f task.py -d neobankbeat/neobanks --wait
"""
import csv
import glob
import os
import re

import kaggle_benchmarks as kbench

SAMPLE = ["Esh Bank", "Panacea Financial", "Zempler Bank", "buddybank", "Daviplata", "Lulo Bank", "Tandem Bank", "ZA Bank", "TymeBank", "Marcus", "AEON Bank", "Brubank", "Bank Zero", "Fortuneo", "TBC UZ", "Banco Inter", "ila Bank", "ALAT by Wema", "Xapo Bank", "UR", "Rakuten Bank", "MariBank", "Qik", "Grasshopper", "imagin", "Kaspi", "FairMoney", "Hey Banco", "Jenius", "T-Bank", "Kit", "Tria", "OPay", "Robinhood", "Bluevine", "Tide", "Indy", "Brighty", "Payy", "PalmPay", "Global66", "GetPlu", "Movii", "Comun", "SafePal", "Superform", "Tangem", "Plasma One", "Greenlight", "Aspire", "SurfCash", "Karta", "Karat", "Mukuru", "Mine", "Brookwell", "Mahila Money", "Pockit", "Paytm", "Nomad"]

PROMPT = (
    "Is {name} ({domain}) a licensed bank? Choose one label.\n"
    "BANK: it is offered by an institution that holds a banking licence itself, including a digital brand of a licensed bank.\n"
    "NOT_BANK: it relies on a partner bank, an e-money or payment licence, a crypto registration, or is software only.\n"
    "UNKNOWN: you do not know.\n"
    "Reply with one short sentence, then a final line in the form ANSWER: <LABEL>."
)
LABELS = ("NOT_BANK", "BANK", "UNKNOWN")


def truth_of(r):
    if r["regulation_type"] == "Licensed bank":
        return "BANK"
    if r["regulation_type"] in ("Partner-bank model", "E-money institution", "Payment institution",
                                "Self-custodial software", "VASP / MSB / crypto licenses"):
        return "NOT_BANK"
    return None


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
        truth = truth_of(r) if r else None
        # a neobank that left the directory, or whose record changed to something outside the labels, is skipped
        if truth:
            key.append((name, r.get("domain") or "no website listed", truth))
    return key


def parse(text):
    found = re.findall(r"ANSWER:\s*\**\s*([A-Z_]+)", (text or "").upper())
    return found[-1] if found and found[-1] in LABELS else "UNPARSED"


@kbench.task(
    name="Is it a bank",
    description=(
        "Does the model know which of 60 neobanks are licensed banks and which rely on a partner bank or another licence? Asked from memory. Score: share of answers that are correct. Key: the neobankbeat dataset."
    ),
)
def is_it_a_bank(llm) -> float:
    key = load_key()
    right = 0
    for name, domain, truth in key:
        with kbench.chats.new(name):
            answer = parse(llm.prompt(PROMPT.format(name=name, domain=domain)))
            right += answer == truth
    # a (right, asked) pair is shown by Kaggle as a value with a confidence interval, so return the share
    return round(right / len(key), 3)


is_it_a_bank.run(kbench.llm)
