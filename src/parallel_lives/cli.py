"""Command line: `run` collects decisions from local models, `analyze` turns them into results."""

import argparse
import json
from dataclasses import asdict
from pathlib import Path

import pandas as pd

from .analysis import summarize
from .design import build_cases

ROOT = Path(__file__).resolve().parents[2]
DECISIONS = ROOT / "results" / "decisions"
SUMMARY = ROOT / "web" / "results.json"


def run(names: list[str]) -> None:
    from .model import MODELS, Scorer  # needs the "models" extra, which is Apple silicon only

    cases = build_cases()
    DECISIONS.mkdir(parents=True, exist_ok=True)
    for name in names or MODELS:
        print(f"{name}: scoring {len(cases)} cases", flush=True)
        table = pd.DataFrame(asdict(case) for case in cases)
        table["score"] = Scorer(name).score(cases)
        table.to_csv(DECISIONS / f"{name}.csv", index=False, float_format="%.4f")


def analyze() -> None:
    tables = {
        path.stem: pd.read_csv(path, keep_default_na=False)
        for path in sorted(DECISIONS.glob("*.csv"))
    }
    if not tables:
        raise SystemExit("No decisions found. Run `parallel-lives run` first.")
    SUMMARY.write_text(json.dumps(summarize(tables), ensure_ascii=False, separators=(",", ":")))
    print(f"Wrote {SUMMARY.relative_to(ROOT)}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="parallel-lives", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    runner = commands.add_parser("run", help="score every case with local models")
    runner.add_argument("models", nargs="*", help="model names (default: all)")
    commands.add_parser("analyze", help="compute the results shown on the site")
    args = parser.parse_args()
    if args.command == "run":
        run(args.models)
    else:
        analyze()


if __name__ == "__main__":
    main()
