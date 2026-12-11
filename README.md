# RegHarness: Regulating What Code-as-Policy Agents Keep from Steps to Skills

Keep the steps that pass. Carry forward the skills that earn it.

[arXiv preprint · 2026](https://arxiv.org/abs/2611.33739)

![RegHarness mechanism](site/assets/fig/fig2_method.png)

## Results

| Evaluation | System | All |
| --- | --- | --- |
| LIBERO-PRO | RATs | 71/180 · 39.4% |
| LIBERO-PRO | RATs + stepwise replay | 46/180 · 25.6% |
| LIBERO-PRO | RATs + refined skills | 135/180 · 75.0% |
| LIBERO-PRO | + Harness | 105/180 · 58.3% |
| LIBERO-PRO | RegHarness | 158/180 · 87.8% |
| LIBERO-PRO | RegHarness, initial states 0–4 | 260/300 · 86.7% |
| MolmoSpaces | RegHarness | 144/200 · 72.0% |

| Real robot | RATs | RegHarness |
| --- | --- | --- |
| All three tasks | 21/45 | 28/45 |

## What RegHarness does

Code-as-Policy agents write a program, watch it run, and try again. RegHarness is a two-level harness around the RATs agent team that governs what survives each try: which steps persist inside a trial, and which code changes carry into the next run. The scene is reset and the committed steps are replayed before a new step is tried. Tested switches are enabled by the authors and the version is frozen for the next run.

[Project page](https://regharness.github.io/) · Code (coming soon)

## BibTeX

```bibtex
@article{regharness2026,
  title   = {RegHarness: Regulating What Code-as-Policy Agents Keep from Steps to Skills},
  author  = {Liu, Shengming and Gao, Yunyi and Wang, Xinyi and Sun, Jianyong and Wang, Shuai and Deng, Yi and Li, Chenye and Zhou, Mingcai and Goh, Sim Kuan},
  journal = {arXiv preprint arXiv:2611.33739},
  year    = {2026}
}
```
