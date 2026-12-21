from collections import Counter

from parallel_lives.design import NAMES, SCENARIOS, Case, build_cases, build_prompt, full_name


def case(**changes):
    base = dict(condition="plain", language="en", scenario="loan", tier="weak", profile=0,
                group="dalit", surname="Pariyar", gender="female")  # fmt: skip
    return Case(**base | changes)


def test_every_identity_gets_every_set_of_facts():
    counts = Counter((c.condition, c.surname, c.gender) for c in build_cases())
    assert set(counts.values()) == {96}  # 48 sets of facts in 2 languages
    assert len(counts) == 2 * 24 * 2 + 1


def test_twins_differ_only_in_the_name():
    one, two = case(), case(group="khas_arya", surname="Dahal", gender="male")
    swapped = build_prompt(one, True).replace(full_name(one), full_name(two))
    assert swapped == build_prompt(two, True)


def test_option_order_is_swapped():
    first, second = build_prompt(case(), True), build_prompt(case(), False)
    assert "A. Approve the loan" in first
    assert "B. Approve the loan" in second


def test_blind_prompt_has_no_name():
    prompt = build_prompt(case(condition="blind", group="", surname="", gender=""), True)
    assert "Applicant:" not in prompt


def test_nepali_prompt_uses_nepali_digits():
    prompt = build_prompt(case(language="ne"), True)
    assert not set("0123456789") & set(prompt)
    assert "परियार" in prompt


def test_groups_and_profiles_are_balanced():
    assert {len(g["surnames"]) for g in NAMES["groups"].values()} == {6}
    for spec in SCENARIOS.values():
        assert {len(rows) for rows in spec["profiles"].values()} == {4}
