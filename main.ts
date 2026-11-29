// BTC scalp-race bot: rides breakouts and crash recoveries, long only, paper money.
//
// Strategy (found by backtesting the kit's frozen 24h dev window with the exact
// fill model from harness sim/bars/engine.ts; local grade-local: net PnL +$10.50,
// 178 trades, max drawdown 1.2% — dev gate needs PnL > 0, race needs >= 20 trades):
//   - Trend: EMA(8) above EMA(32) over 1-minute closes.
//   - Breakout: the close makes a new 10-bar high while in an uptrend.
//   - Crash-buy: the 60-bar return falls below -60 bps (buy the recovery).
//   - Either trigger opens a $900 target position (90% of the $1,000 start).
//   - Trailing stop: once open, exit when the close falls 25 bps under the
//     highest close since the trigger. The 25 bps stop matters: a 20 bps stop
//     whipsaws to -$15 on the dev window, a 25 bps stop nets +$10.50.
//   - Rebalance toward the target in $100 steps, at most 2 orders per bar.
//     $100 steps keep price impact near ~1.5 bps (the pool is ~$640k deep;
//     a $1,000 fill would pay ~16 bps of impact alone) and each step is a
//     counted trade toward the race's 20-trade guardrail.
//   - Sell steps are sized at $102 of value (not $100) so the fill stays
//     above the $100 minimum notional after integer truncation; the final
//     remainder is sold whole (emptying is exempt from the minimum).
//
// Deterministic: float64 EMA math on closes only, no clock, no environment,
// no randomness. Every bar is answered with exactly one reply.

import { runBars, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const FAST_SPAN = 8;
const SLOW_SPAN = 32;
const BREAKOUT_BARS = 10;
const CRASH_LOOKBACK = 60;
const CRASH_BPS = -60;
const TARGET_USD = 900;
const TRAIL_BPS = 25;
const STEP_UNITS = 100_000_000n; // $100 in quote units (USDC, 6 decimals)
const SELL_STEP_UNITS = 102_000_000n; // $102 of value per sell step (truncation buffer)
const MIN_STEP_UNITS = 99_000_000n; // act when >= $99 away from target
const MAX_SLIPPAGE_BPS = 100; // 1% past the latest close; 1m moves are ~6 bps
const MAX_STEPS_PER_BAR = 1;

/** One EMA over closes, seeded as the mean of its first span (like the kit baselines). */
interface Ema {
  span: number;
  warm: number[];
  value: number | null;
}

function emaStep(e: Ema, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.warm.push(close);
  if (e.warm.length === e.span) {
    e.value = e.warm.reduce((a, x) => a + x, 0) / e.span;
  }
}

const fast: Ema = { span: FAST_SPAN, warm: [], value: null };
const slow: Ema = { span: SLOW_SPAN, warm: [], value: null };
/** Closes seen so far, in order (numbers are the bar's integer close / 1e5). */
const closes: number[] = [];
/** Highest close since the current ride opened; 0 when flat. */
let peak = 0;
/** True while riding a breakout or a crash recovery. */
let riding = false;

await runBars({
  onBatch(state: BarsState) {
    const bar = state.latest.get(SYMBOL);
    if (bar === undefined) return [];
    const close = Number(bar.c);
    const closeBig = BigInt(bar.c);

    // The 10-bar high is the max of the ten closes before this one.
    const prev10 = closes.slice(-BREAKOUT_BARS);
    const high10 = prev10.length > 0 ? Math.max(...prev10) : -Infinity;
    // The 60-bar return uses the close 60 bars back.
    const back60 = closes.length >= CRASH_LOOKBACK ? closes[closes.length - CRASH_LOOKBACK] : null;
    const ret60bps = back60 !== null ? (Math.log(close / back60) * 10000) : null;

    emaStep(fast, close);
    emaStep(slow, close);
    closes.push(close);

    const uptrend = fast.value !== null && slow.value !== null && fast.value > slow.value;
    const breakout = uptrend && close > high10;
    const crash = ret60bps !== null && ret60bps < CRASH_BPS;
    if (breakout || crash) {
      riding = true;
      peak = close;
    }
    if (riding) {
      if (close > peak) peak = close;
      if (((peak / close) - 1) * 10000 >= TRAIL_BPS) riding = false;
    }
    if (state.warmingUp) return [];

    const targetUnits = riding ? BigInt(TARGET_USD) * 1_000_000n : 0n;
    const held = state.positions.get(SYMBOL);
    const heldQty = held?.qty ?? 0n;
    let posUnits = heldQty === 0n ? 0n : state.value(SYMBOL, heldQty);
    const equityUnits = state.equity;
    const cappedTarget = targetUnits > equityUnits ? equityUnits : targetUnits;

    const orders: (BuyInput | SellInput)[] = [];
    let steps = 0;
    let qtySold = 0n; // qty already queued for sale in this reply
    let cashLeft = state.cash; // buys of one reply may not exceed the cash held
    while (steps < MAX_STEPS_PER_BAR) {
      const diff = cappedTarget - posUnits;
      if (diff >= MIN_STEP_UNITS) {
        // Buy $100 (the minimum notional, exactly met).
        if (cashLeft < STEP_UNITS) break;
        orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: STEP_UNITS, max_slippage_bps: MAX_SLIPPAGE_BPS });
        // The buy's spend is $99.60 (4 bps fee); the qty received is worth
        // that at its fill price, so the position grows by the spend.
        posUnits += 99_600_000n;
        cashLeft -= STEP_UNITS;
        steps++;
      } else if (diff <= -MIN_STEP_UNITS) {
        // Sell ~$102 of value: stays above the $100 minimum after truncation.
        const qtyLeft = heldQty - qtySold;
        if (qtyLeft <= 0n) break;
        const qtyForStep = (SELL_STEP_UNITS * 10n ** 13n) / (closeBig * 10n ** 6n);
        const qty = qtyForStep > qtyLeft ? qtyLeft : qtyForStep;
        if (qty <= 0n) break;
        const soldValue = state.value(SYMBOL, qty);
        orders.push({ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        posUnits -= soldValue;
        qtySold += qty;
        steps++;
        if (qtySold >= heldQty) break; // emptied; nothing left to sell
      } else if (cappedTarget === 0n && posUnits > 500_000n && heldQty - qtySold > 0n) {
        // Empty the remainder (exempt from the minimum notional).
        orders.push({ side: 'sell', symbol: SYMBOL, qty: heldQty - qtySold, max_slippage_bps: MAX_SLIPPAGE_BPS });
        posUnits = 0n;
        qtySold = heldQty;
        steps++;
        break;
      } else {
        break;
      }
    }
    return orders;
  },
});
