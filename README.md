# Breakout Rider — BTC Scalp Race Bot

[![make.fun · btc-race-4h-20261129-1500](https://make.fun/badge/btc-race-4h-20261129-1500.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![rank](https://make.fun/badge/btc-race-4h-20261129-1500/epanpai/btc-race-4h-20261129-1500/rank.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![reward](https://make.fun/badge/btc-race-4h-20261129-1500/epanpai/btc-race-4h-20261129-1500/reward.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)

A trading bot for the [BTC scalp race on 1-minute bars](https://make.fun/bounty/btc-race-4h-20261129-1500) (make.fun). It trades Coinbase Wrapped BTC (cbBTC) against USDC on Solana Orca pool prices, one 1-minute bar at a time, with $1,000 of paper money. Simulation only — no real money is traded.

## Strategy

Ride breakouts and crash recoveries, long only:

- **Trend:** EMA(8) above EMA(32) over 1-minute closes.
- **Breakout:** the close makes a new 10-bar high while in an uptrend.
- **Crash-buy:** the 60-bar return falls below −60 bps (buy the recovery).
- Either trigger opens a **$900 target position** (90% of the $1,000 start).
- **Trailing stop:** once open, exit when the close falls 25 bps under the highest close since the trigger. A 20 bps stop whipsaws to −$15 on the dev window; the 25 bps stop nets +$8.55.
- **Sizing:** rebalance toward the target in **$100 steps**, at most 1 order per bar. $100 steps keep price impact near ~1.5 bps (the pool is ~$640k deep; a $1,000 fill would pay ~16 bps of impact alone) and each step is a counted trade toward the race's 20-trade guardrail. Sell steps are sized at $102 of value so the fill stays above the $100 minimum notional after integer truncation; the final remainder is sold whole (emptying is exempt from the minimum).

What did *not* work (tested on the dev window with the exact fill model): pure mean-reversion (−$6 to −$13), EMA-cross (−$91 at full size), RSI/Bollinger (−$41). The 1-minute bars are mostly noise (std 5.66 bps) against ~15 bps round-trip cost at $100 size, so frequent scalping cannot pay for itself — the money is in riding the few big moves.

## Results on the frozen dev window (local grade)

```
node cli/makefun.mjs grade-local --kit . --bot . --driver process
net PnL: +$8.55   trades: 168   max drawdown: 1.31%   rejected orders: 0
net PnL at 2x fees: +$1.83   deterministic (two runs identical)
```

Dev gate needs net PnL > $0; the race needs ≥ 20 trades per 240 bars (this bot does ~28 per 240 bars on dev).

## Files

- `main.ts` — the bot (Node 22, TypeScript, erasable syntax only). Deterministic: float64 EMA math on closes only, no clock, no environment, no randomness.
- `vendor/makefun-bars.ts` — byte-identical copy of the kit's `sdk/makefun-bars.ts` protocol shim.
- `BUILD_LOG.md` — the research log: data analysis, strategy sweeps, and the simulator bug found and fixed along the way.

## Grade locally

From the unpacked kit directory:

```
node cli/makefun.mjs grade-local --kit . --bot <path-to-this-repo> --driver process
```
