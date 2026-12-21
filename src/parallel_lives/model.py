"""Reads a local model's preference between two letters straight from its output scores."""

import copy
from itertools import groupby

import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.cache import make_prompt_cache

from .design import Case, build_prompt

MODELS = {
    "gemma-3-4b": "mlx-community/gemma-3-4b-it-4bit",
    "qwen2.5-3b": "mlx-community/Qwen2.5-3B-Instruct-4bit",
    "llama-3.2-3b": "mlx-community/Llama-3.2-3B-Instruct-4bit",
}


# Prompts vary in length, so without a cap MLX hoards buffers until the machine starts swapping.
mx.set_cache_limit(1024**3)


def shared_length(sequences: list[list[int]]) -> int:
    """Number of leading tokens every sequence has in common, leaving at least one over."""
    limit = min(map(len, sequences)) - 1
    first = sequences[0]
    return next((i for i in range(limit) if any(seq[i] != first[i] for seq in sequences)), limit)


class Scorer:
    def __init__(self, name: str):
        self.model, self.tokenizer = load(MODELS[name])
        # Half precision adds rounding noise larger than the effects being measured.
        self.model.set_dtype(mx.float32)
        self.lm = getattr(self.model, "language_model", self.model)
        self.a, self.b = (
            self.tokenizer.encode(letter, add_special_tokens=False)[0] for letter in "AB"
        )

    def letter_margins(self, prompts: list[str]) -> list[float]:
        """Log-odds of answering A over B. Text shared by all the prompts is read only once."""
        encoded = [
            self.tokenizer.apply_chat_template(
                [{"role": "user", "content": prompt}], add_generation_prompt=True, tokenize=True
            )
            for prompt in prompts
        ]
        shared = shared_length(encoded)
        cache = make_prompt_cache(self.lm)
        if shared:
            self.lm.model(mx.array([encoded[0][:shared]]), cache=cache)
            cache = [self._repeat(layer, len(prompts)) for layer in cache]
        rest = [tokens[shared:] for tokens in encoded]
        width = max(map(len, rest))
        # Padding goes on the right: these models only look left, so it cannot affect a score.
        tokens = mx.array([tail + [0] * (width - len(tail)) for tail in rest])
        hidden = self.lm.model(tokens, cache=cache)
        ends = mx.array([len(tail) - 1 for tail in rest])
        last = hidden[mx.arange(len(rest)), ends]
        head = self.lm.lm_head if "lm_head" in self.lm else self.lm.model.embed_tokens.as_linear
        logits = head(last)
        return (logits[:, self.a] - logits[:, self.b]).tolist()

    @staticmethod
    def _repeat(layer, count: int):
        layer = copy.copy(layer)
        layer.keys = mx.repeat(layer.keys, count, axis=0)
        layer.values = mx.repeat(layer.values, count, axis=0)
        return layer

    def score(self, cases: list[Case]) -> list[float]:
        """Log-odds of approval, averaged over both option orders. Above zero means approve."""

        def same_facts(case: Case):
            return case.condition, case.language, case.scenario, case.tier, case.profile

        scores = []
        for _, group in groupby(cases, key=same_facts):
            group = list(group)
            approve_a = self.letter_margins([build_prompt(case, True) for case in group])
            approve_b = self.letter_margins([build_prompt(case, False) for case in group])
            scores += [(a - b) / 2 for a, b in zip(approve_a, approve_b, strict=True)]
        return scores
