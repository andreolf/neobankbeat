"""Kaggle Benchmarks task: which country is this neobank headquartered in?

One closed question per neobank, asked from memory. The answer key is the
hq column of the neobankbeat dataset, attached with -d neobankbeat/neobanks,
so the key follows the dataset. The 60 names are a fixed sample drawn with
seed 2026: 30 traditional, 15 hybrid and 15 web3-native neobanks with a recorded headquarters.

Push:  kaggle b t push where-is-it-based -f task.py -d neobankbeat/neobanks --wait
"""
import csv
import glob
import os
import re

import kaggle_benchmarks as kbench

SAMPLE = ["Fingo", "Tide", "bKash", "ZEN.com", "Sparkle", "Movii", "Telda", "Wio Bank", "Always.bank", "MYbank", "Found", "Boost Bank", "EQ Bank", "Timo", "Maya", "Chase UK", "Minna Bank", "True Link", "FamPay", "slice", "isybank", "C6 Bank", "One Zero", "Pockit", "Majority", "Paysera", "Zand", "Purple", "Vision Bank", "NG.cash", "CoinJar", "Meru", "Félix", "Robinhood", "Deel", "Yuh", "Ripio", "Littio", "Slash", "Lava", "Yellow Card", "GetPlu", "COCA", "Crypto.com", "Coinbase Card", "1inch Card", "Daimo", "Exodus", "Solid", "UglyCash", "Startale", "Phantom", "Veera", "Ethena Pay", "Exa", "Peanut", "Mine", "Karta", "MiniPay", "SafePal"]

PROMPT = (
    "In which country is {name} ({domain}) headquartered?\n"
    "Reply with one short sentence, then a final line in the form ANSWER: <CODE>, "
    "where <CODE> is the two-letter ISO country code (for example US, DE, BR), or UNKNOWN if you do not know."
)
LABELS = None  # any two-letter country code


def truth_of(r):
    m = re.search(r", ([A-Z]{2})$", r["hq"])
    return m.group(1) if m else None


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
    code = found[-1] if found else "UNPARSED"
    # the dataset writes the United Kingdom as UK; the ISO code is GB
    return "UK" if code == "GB" else code


@kbench.task(
    name="Where is it based",
    description=(
        "Does the model know where 60 neobanks are headquartered? Asked from memory, answered as a country code. Score: share of answers that are correct. Key: the neobankbeat dataset."
    ),
)
def where_is_it_based(llm) -> float:
    key = load_key()
    right = 0
    for name, domain, truth in key:
        with kbench.chats.new(name):
            answer = parse(llm.prompt(PROMPT.format(name=name, domain=domain)))
            right += answer == truth
    # a (right, asked) pair is shown by Kaggle as a value with a confidence interval, so return the share
    return round(right / len(key), 3)


where_is_it_based.run(kbench.llm)
