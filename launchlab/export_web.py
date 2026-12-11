#--------------------------------------------------------------#
# export_web.py
# Writes the files the web app reads (spec 01 step 8) into web/data/:
#
#   reference/<venue>.json   every sampled graduate's figures at each
#                            complete age 0-30, plus its day-15 and day-30
#                            outcome, for the lookup's buckets
#   study.json               what the study page shows
#
# Run after build_dataset.py:
#   .venv/bin/python launchlab/export_web.py
#--------------------------------------------------------------#

# Imports libraries
import hashlib
import json

import pandas as pd

from config import ROOT, OUTPUT_DIR, VENUES, DECIMALS, HORIZON_DAYS, PULL_SHARE
#--------------------------------------------------------------#

WEB_DATA = ROOT / "web" / "data"
FIGURES = ["volume_24h", "active_days", "return", "max_loss", "holders"]
#--------------------------------------------------------------#

def num(x):
    if x is None or (isinstance(x, float) and pd.isna(x)):
        return None
    if isinstance(x, (bool,)):
        return int(x)
    v = round(float(x), DECIMALS)
    return int(v) if v.is_integer() else v


def study_hash():
    f = OUTPUT_DIR / "manifest.json"
    return hashlib.sha256(f.read_bytes()).hexdigest() if f.exists() else None
#--------------------------------------------------------------#

# One venue's reference set. Rows per age are
#   [pool index, volume_24h, active_days, return, max_loss, holders]
# outcomes[pool index] = [inactive at day 15, inactive at day 30],
# each 1, 0 or null (not old enough).
def reference(venue, ages, pools, sha):
    vp = pools[(pools["venue"] == venue) & (pools["status"] != "excluded")]
    index = {p: i for i, p in enumerate(vp["pool"])}
    va = ages[(ages["venue"] == venue) & ages["pool"].isin(index)]

    by_age = {str(a): [] for a in range(HORIZON_DAYS + 1)}
    # to_dict, not itertuples: "return" is a Python keyword and gets renamed
    for r in va.to_dict("records"):
        by_age[str(int(r["age"]))].append([index[r["pool"]]] + [num(r[f]) for f in FIGURES])

    outcomes = [[None, None] for _ in index]
    for n, k in ((15, 0), (30, 1)):
        at = va[va["age"] == n]
        for r in at.to_dict("records"):
            outcomes[index[r["pool"]]][k] = 0 if bool(r["active"]) else 1

    return {
        "venue": venue,
        "study_hash": sha,
        "columns": ["pool", *FIGURES],
        "pools": len(index),
        "ages": by_age,
        "outcomes": outcomes,
    }
#--------------------------------------------------------------#

def clean(obj):
    if isinstance(obj, float):
        return None if pd.isna(obj) else round(obj, DECIMALS)
    if isinstance(obj, dict):
        return {k: clean(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [clean(v) for v in obj]
    return obj


def records(df, cols):
    cols = [c for c in cols if c in df]
    return clean(df[cols].astype(object).where(df[cols].notna(), None).to_dict("records"))


# For each repeat-pull wallet, how many graduate pools it took >= 50% from on
# each venue, with the same selection as wallets.label_wallets. The study
# page shows Meteora withdrawals apart from PumpSwap pulls (peer review
# item 3), so it needs the venue, which wallets.csv does not carry.
def wallet_venues(wallets, removals):
    if wallets.empty or removals.empty:
        return wallets
    graduates = removals[removals["group"].isna()] if "group" in removals else removals
    pulls = graduates[pd.to_numeric(graduates["pull_share"], errors="coerce") >= PULL_SHARE]
    counts = pulls.groupby(["wallet", "venue"])["pool"].nunique().unstack(fill_value=0)
    out = wallets.copy()
    out["pools_by_venue"] = [
        {v: int(counts.at[w, v]) for v in counts.columns if w in counts.index and counts.at[w, v]}
        for w in out["wallet"]]
    return out


def study(summary, pools, ages, wallets, counts, sha):
    # Median of each figure at each age, per venue, for the study charts
    curves = {}
    for venue in VENUES:
        va = ages[ages["venue"] == venue]
        curves[venue] = [
            {"age": int(a), "n": len(g),
             "share_active": float(g["active"].astype(bool).mean()),
             "median_return": float(g["return"].median()) if g["return"].notna().any() else None,
             "median_holders": float(g["holders"].median()) if g["holders"].notna().any() else None}
            for a, g in va.groupby("age")]

    return clean({
        "study_hash": sha,
        "generated_at": summary["generated_at"],
        "freeze": summary["freeze"],
        "launch_days": summary["launch_days"],
        "venues": summary["venues"],
        "graduations": summary["graduations"],
        "graduations_per_day": records(counts, ["venue", "launch_date", "graduations",
                                               "sol_graduates", "excluded_non_sol", "failed_check", "sampled"]),
        "curves": curves,
        "non_graduates": summary["non_graduates"],
        "wallets": records(wallets, ["wallet", "label", "rule", "pools_pulled", "pools_by_venue", "pulled_usd",
                                     "first_pull", "last_pull", "example_pools"]),
    })
#--------------------------------------------------------------#

def main():
    summary = json.loads((OUTPUT_DIR / "summary.json").read_text())
    pools = pd.read_csv(OUTPUT_DIR / "pools.csv")
    ages = pd.read_csv(OUTPUT_DIR / "ages.csv")
    counts = pd.read_csv(OUTPUT_DIR / "graduations_per_day.csv")
    wf = OUTPUT_DIR / "wallets.csv"
    wallets = pd.read_csv(wf) if wf.exists() and wf.stat().st_size > 1 else pd.DataFrame()
    rf = OUTPUT_DIR / "removals.csv"
    removals = pd.read_csv(rf) if rf.exists() and rf.stat().st_size > 1 else pd.DataFrame()
    wallets = wallet_venues(wallets, removals)
    sha = study_hash()

    (WEB_DATA / "reference").mkdir(parents=True, exist_ok=True)
    for venue in VENUES:
        ref = reference(venue, ages, pools, sha)
        (WEB_DATA / "reference" / f"{venue}.json").write_text(json.dumps(ref, separators=(",", ":")) + "\n")
        print(f"{venue}: {ref['pools']} pools in the reference set")

    (WEB_DATA / "study.json").write_text(
        json.dumps(study(summary, pools, ages, wallets, counts, sha), indent=1) + "\n")
    print(f"Wrote {WEB_DATA}. Study hash {sha}")


if __name__ == "__main__":
    main()
