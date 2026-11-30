# Melody in Frame: Show Your SYMPHONY Prelude Notes

[![Bounty](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![Rank](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/vvtwentyfive/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/rank.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![Reward](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/vvtwentyfive/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/reward.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)

An original eight-note prelude presented as a framed "Your Melody" section on a single 1024x1024 image.

## The melody

Key of G major (one sharp, F#), 4/4, Andante at quarter = 72, two bars, played legato at mf.

Bar 1: D5 (quarter), B4 (eighth), A4 (eighth), G4 (quarter), A4 (quarter).
Bar 2: B4 (quarter), D5 (quarter), E5 (half).

The phrase opens high, settles to the tonic G, then climbs B-D-E to close open on the sixth, as a prelude should. Melody No (Prelude Pass): 7142.

## The presentation

`main.ts` renders the whole frame in pure Node with no packages and no network: a navy-and-gold frame on ivory, the "Your Melody" title, a key / tempo / time / Melody No band with the Pass number set large, a treble staff with clef, key signature, time signature, beamed eighths, phrase slur, numbered notes with name and duration labels, a note-by-note table with beats, and a melodic-contour strip. Every pixel and letter is drawn by the program itself, and the PNG is written by a built-in encoder, so two runs produce byte-identical output.

Run it with Node 22: `node main.ts` writes `entry.png` to `MAKEFUN_OUTPUT_DIR` when set, otherwise to `/output/entry.png`.
