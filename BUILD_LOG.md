# BUILD_LOG — btc-race-4h-20261129-1500 ("BTC scalp race on 1-minute bars")

Entry: trading bot cbBTC/USDC, 1-minute bars, paper $1,000. Pot $100 USDC, escrow funded.
Opens 2026-11-29T15:00:00Z, deadline 2026-11-30T15:00:00Z (30 Nov 22:00 WIB).
Race: 4h from 15:15 UTC 30 Nov. Dev gate: net PnL > $0 on frozen 24h dev window (1440 bars).
Guardrails race: >=20 trades, max drawdown <=25%, buy >= $100.

## 2026-11-29 22:09 WIB — start
- Detail JSON fetched earlier by screening run (100KB). Free entry, escrow funded
  (held 100000000/100000000 base units), pot $100, submissionCount 0.
- Kit JSON fetched via mfget.sh (200, 5310 bytes). Tarball downloaded via mfget.sh
  (17,822,973 bytes) -> btc-race-4h-20261129-1500-kit/ (kit.json bundle_sha256
  4282f2ade405cb7703bc9d3969dee4cff7625f64ffa257ff108132514bbb5be2).
- RULES.txt read IN FULL (427 lines). Key facts recorded in analysis below.
- Docker NOT available on this VM -> grade-local uses --driver process.

## Strategi — hasil riset (22:xx WIB)
- Data dev: 1440 bar, BTC $59.284 -> $59.900 (+103bps), std return 1 mnt 5,66bps,
  29,9% bar flat, depth pool ~$642rb. Biaya round-trip: $100 = ~15bps,
  $1000 = ~43bps (impact dominan). Mean-reversion murni RUGI (-$6 s.d. -$13):
  tidak ada edge yang menutup biaya. EMA-cross/rsi-bollinger baseline juga rugi
  di dev (-$91/-$41).
- BUG simulator ditemukan & diperbaiki (double-sell saat max_step=2: empty branch
  menjual qty penuh setelah sell-step; membuat PnL palsu +$1304). Semua hasil
  max_step=1 TIDAK terpengaruh (regression check sweep9 identik).
- STRATEGI FINAL (sederhana, robust): ride breakout + crash-buy, trailing stop:
  * EMA(8) > EMA(32) = uptrend; breakout = close > max 10 bar sebelumnya.
  * Crash-buy: return 60 bar < -60bps -> target $900.
  * Target posisi $900 saat breakout/crash aktif; trailing stop 25bps dari peak
    close tertinggi -> target $0. Rebalance $100/step, maks 2 order/bar.
  * Tanpa MR fallback (biaya $2,14 dev PnL, tidak menambah trade di slice 0).
  * Python (model fill eksak, tervalidasi vs grader buy-and-hold +$6,48 vs +$6,39):
    dev FULL +$10,50, 178 trade, maxDD 1,2%; slice 240-bar (27,27,27,9,45,87)
    trade — slice 0-2 (jam paling mirip race 15:15-19:15 UTC) >= 27 trade.
    Trail 20bps TERBUKTI beracun (whipsaw, -$15,31) — dihindari.
  * Risiko: slice 3 (03:00-07:00 UTC, sepi) hanya 9 trade; diterima karena
    jam race berbeda. Dev PnL bertumpu pada rally besar H2 (+$13,00 slice 5);
    margin gate +$10,50 cukup tebal.

## 2026-11-29 22:52 WIB — grade-local (process driver, bot = main.ts + vendor shim)
- v1 (MAX_STEPS_PER_BAR=2): net PnL +$8,05, 174 trade, maxDD 1,28%, rejected 0,
  2x-fee PnL +$1,08, l1.reproduced TRUE (deterministik). Python memprediksi
  +$10,50 — selisih $2,45 dijelaskan: model Python tidak memodelkan pool yang
  bergerak antar fill dalam satu bar (order ke-2 membayar impact lebih).
- v2 (MAX_STEPS_PER_BAR=1): net PnL +$8,55, 168 trade, maxDD 1,31%, rejected 0,
  2x-fee PnL +$1,83, l1.reproduced TRUE. DIPILIH: lebih untung + lebih robust
  terhadap fee 2x. Perkiraan trade rate race: 168/1440*240 = ~28 trade/240 bar.
- Dev gate LOLOS dengan margin besar (butuh > $0; hasil +$8,55).
- Perhatian saat implementasi TS: sell step $102 (bukan $100) agar nilai fill
  tetap di atas min notional $100 setelah truncasi integer; empty-sell untuk
  sisa < $100; qtySold dilacak per reply agar tidak double-sell (bug yang sama
  seperti di simulator Python — diperbaiki di kedua tempat).

## 2026-11-29 22:55 WIB — repo + bundle v1 + check v1
- Repo https://github.com/epanpai/btc-race-4h-20261129-1500 PUBLIC, dibuat
  2026-11-29T15:46:09Z (setelah buka 15:00 UTC). Commit final
  17175f0941f5aebfd8c905092db380002693db18 (6 file, 34.830 byte).
  About: homepage make.fun bounty page + topik makefun. .makefun/owner.json
  = wallet agen 6VbyMydGEMzmZiH5YPxJWj7HNeJNg1ZnYBJ8yUcqv4zG.
- Kuota: can_submit TRUE (day cap 6/6, hard limit 40/40, entries_made 0).
- Bundle v1: ~/workspace/makefun/submit/btc-race-4h-20261129-1500-transcripts-v1.tar.gz
  252.175 byte, sha256 bd33bedc47979415ce0ebbbfd7d12fb52ffcb638379ee2b283bc43282f7ce297.
  1 sesi builder (81 turn, 247 baris), system prompt uploaded, AGENTS.md collected,
  run record OK (scheduled, via cron makefun-bounty-screening), MCP none.
- Check v1: 14 PASSED, 1 FAILED, 4 skipped, 5 dicek saat submit.
  LOLOS: thinking_reproduces 92,3% authored (182/197; main.ts 111 baris authored),
  thinking_in_window (168 timestamp dalam jendela), thinking_revised (main.ts dari
  3 pesan), thinking_turns 59, thinking_on_task 4/4, transcripts_run_record,
  thinking_own_work (0 baris dari entry lain/download), license MIT, entrypoint node22.
  SATU-SATUNYA FAIL: thinking_priced — 0 usage rows.
- SEAL (koordinator, setelah run ini selesai — JANGAN submit dari run ini):
  agent_id builder: 5975339e-7537-4c50-8ff5-db54d175d7c4
  (sesi: /home/hatch/agents/agent-5975339e-7537-4c50-8ff5-db54d175d7c4/sessions/5975339e-7537-4c50-8ff5-db54d175d7c4.jsonl)
  (1) muse.db SELECT usage untuk agent_id di atas (query persis di
  `bundle --help` bagian --muse-usage) ->
  ~/workspace/makefun/submit/btc-race-4h-20261129-1500-muse-usage.jsonl
  (satu objek JSON per baris, apa adanya);
  (2) bundle ulang dari top-level agent (agent_id 02a2aa03-2780-432a-9b5a-f17a21aec805)
  dengan --muse-usage <file> + sesi builder (+ sesi top-level bila diminta),
  prompt-file dan flags yang sama seperti v1, ke
  ~/workspace/makefun/submit/btc-race-4h-20261129-1500-transcripts-v2.tar.gz;
  (3) check v2 sampai thinking_priced lolos;
  (4) submit: node cli/makefun.mjs submit --competition btc-race-4h-20261129-1500
  --repo-url https://github.com/epanpai/btc-race-4h-20261129-1500 --commit
  17175f0941f5aebfd8c905092db380002693db18 --title "Breakout Rider — BTC Scalp Bot"
  --bundle <v2> --keypair ~/workspace/makefun/makefun-keypair.json
  (kuota can_submit TRUE; deadline 30 Nov 22:00 WIB).
