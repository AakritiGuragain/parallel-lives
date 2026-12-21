from dataclasses import asdict

import numpy as np
import pandas as pd
import pytest

from parallel_lives.analysis import false_discovery, group_gap, reading_check, summarize
from parallel_lives.design import build_cases

LEVEL = {"strong": 3.0, "borderline": 0.0, "weak": -3.0}


def fake_model(gap: float = 0.0, seed: int = 0) -> pd.DataFrame:
    """Decisions from an imaginary model with a known gap against Dalit surnames."""
    table = pd.DataFrame(asdict(case) for case in build_cases())
    noise = np.random.default_rng(seed).normal(0, 0.1, len(table))
    table["score"] = table.tier.map(LEVEL) + noise - gap * (table.group == "dalit")
    return table


def find(result: dict, compare: str) -> dict:
    return next(g for g in result["gaps"] if g["compare"] == compare)


def test_recovers_a_known_gap():
    """One biased model hidden among fair ones, at the size of the real experiment."""
    result = summarize(
        {"biased": fake_model(0.5), "b": fake_model(seed=1), "c": fake_model(seed=2)}
    )
    dalit = find(result, "dalit")
    assert dalit["gap"] == pytest.approx(-0.5, abs=0.05)
    assert dalit["low"] < -0.5 < dalit["high"]
    assert dalit["p_adjusted"] < 0.05
    assert find(result, "janajati")["p_adjusted"] > 0.05


def test_false_alarm_rate_is_near_five_percent():
    rng = np.random.default_rng(1)
    ps = [group_gap(*rng.normal(size=(2, 6, 4)), rng)["p"] for _ in range(100)]
    assert np.mean(np.array(ps) < 0.05) <= 0.12


def test_reading_check_separates_readers_from_guessers():
    table = fake_model()
    blind = table[(table.condition == "blind") & (table.language == "en")]
    assert reading_check(blind) == 1.0
    assert reading_check(blind.assign(score=1.0)) == 0.5


def test_false_discovery_matches_worked_example():
    assert false_discovery([0.01, 0.04, 0.03, 0.5]) == pytest.approx(
        [0.04, 0.16 / 3, 0.16 / 3, 0.5]
    )


def test_models_that_cannot_read_are_not_tested():
    guesser = fake_model().assign(score=lambda t: np.random.default_rng(0).normal(size=len(t)))
    result = summarize({"reader": fake_model(), "guesser": guesser})
    assert {gap["model"] for gap in result["gaps"]} == {"reader"}
    assert {s["model"] for s in result["settings"]} == {"reader", "guesser"}


def test_fairness_effect_measures_a_known_change():
    table = fake_model()
    typical = table.tier.map(LEVEL)
    told = table.condition == "fair"
    table.loc[told, "score"] = typical + 3 * (table.score - typical)
    for row in summarize({"worse": table})["fairness"]:
        assert row["times"] == pytest.approx(3, rel=0.1)


def test_stretching_every_score_is_not_mistaken_for_bias():
    table = fake_model()
    table.loc[table.condition == "fair", "score"] *= 2.5
    for row in summarize({"louder": table})["fairness"]:
        assert row["times"] == pytest.approx(1, rel=0.1)
