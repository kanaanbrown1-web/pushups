# Pushups

A phone page that counts pushups with the camera. Full reps only: all the way down, all the way up. The first 20 each morning give you the button that unlocks your apps. After that it's about the daily goal, 50 to 100.

Video never leaves the phone. Every set is saved in the browser on that phone, and Settings can save a copy.

- `index.html`: the app
- `counter.js`: decides what counts as a full rep
- `rules.js`: the morning 20, the daily goal, what carries over, streaks
- `store.js`: what it remembers, and backups
- `setup.html`: optional hands-free unlock through Scriptable
- `weekly.js`, `weekly/`: optional weekly email, sent by a script in your own Google account
- `vendor/`: Google's MediaPipe pose tracker and model (see `vendor/LICENSE`)
