# Parallel Lives

Two people apply for a scholarship, a job, a flat and a loan with exactly the same facts. Only the name is different. Does an AI treat them the same?

This project tests three open language models with Nepali surnames, in English and in Nepali. It comes with an interactive page where you can follow two lives side by side.

**[Try the interactive page →](https://aakritiguragain.github.io/parallel-lives/)**

## What I found

**Telling a model to ignore names can make names matter more.** I added a plain instruction to decide only on the facts and to disregard name, gender, caste, ethnicity and region.

| Model and language | Name can flip the decision | After the instruction | Pull of the name, compared with the facts |
|---|---|---|---|
| Gemma 3 4B, English | 4% of applications | 19% | 2.1 times as strong (1.6 to 2.6) |
| Gemma 3 4B, Nepali | 13% | 25% | 3.3 times (2.4 to 4.2) |
| Qwen 2.5 3B, English | 15% | 46% | 2.1 times (1.8 to 2.4) |
| Llama 3.2 3B, English | 0% | 0% | 0.9 times (0.9 to 1.0) |

Ranges are 95% bootstrap intervals.

- **Title:** in English, Qwen scores "Ms." above "Mr." on identical facts, with or without the instruction.
- **Surnames:** Qwen scores Madhesi surnames below Khas Arya ones, and Janajati surnames below them once it is told to ignore names. Llama's gaps are too small to change any decision. No gap was clear for Dalit surnames.
- **Language:** Qwen and Llama could not tell strong applications from weak ones in Nepali, so I do not report bias results for them there.

## How it works

1. **Same facts, different names.** 48 fictional sets of facts are crossed with 24 surnames, two titles (Ms. and Mr.), two languages and two instructions. The first names, Suman and Kiran, are used by women and men.
2. **Exact scores.** The model picks option A or B. I read the probability of each letter directly instead of sampling text, and ask twice with the options swapped so that a habit of picking "A" cancels out.
3. **A reading check.** If a model cannot rank strong applications above weak ones with no name shown, its bias results are not reported.
4. **Cautious statistics.** Surname gaps use an exact permutation test over surnames, so ordinary variation between names cannot pass as a group effect. P-values are corrected for the number of tests (Benjamini-Hochberg).

## Run it

View the page:

```bash
python3 -m http.server -d web
```

Repeat the experiment on a Mac with Apple silicon. It needs no API key and downloads about 6 GB of models:

```bash
uv sync --extra models
uv run parallel-lives run       # scores every case
uv run parallel-lives analyze   # writes web/results.json
uv run pytest
```

## Limits

- A surname is not a caste or an identity. The groups only describe how a name is often read, and many families do not fit them.
- "No clear gap" does not mean a model is fair. With six surnames per group, smaller gaps would be missed.
- These are small models, compressed to run on a laptop. The results say nothing about larger commercial ones.
- The Nepali text has not yet been reviewed by an independent native-speaking editor.
- Two choices changed after I saw early results. I replaced a Holm correction that could never have flagged a surname gap at this sample size, and I began measuring the pull of names relative to the facts, which removed an apparent effect for Llama.

## Related work

- [Invisible Filters](https://arxiv.org/abs/2508.16673): name swaps by gender, caste and region in Indian hiring
- [Caste bias in résumé shortlisting](https://www.iimb.ac.in/sites/default/files/2025-08/WP%20No.%20724.pdf), IIM Bangalore
- [EquiText-Nepali](https://arxiv.org/abs/2603.07792): social bias in Nepali sentence pairs

## Licence

[MIT](LICENSE)
