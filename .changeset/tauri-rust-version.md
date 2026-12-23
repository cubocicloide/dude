---
'@cubocicloide/stack-tauri': patch
---

The Rust side of a new tauri project declares what it needs, and `dude doctor` checks it.

- `src-tauri/Cargo.toml` declares `rust-version = "1.92"`, the oldest rustc that builds Tauri 2.13 and wry 0.58, and moves to edition 2024. With it comes resolver 3: when Cargo resolves (the first build, `cargo update`), it takes the newest release of each dependency that builds on `rust-version`, if there is one. A later Tauri release that needs a newer rustc then no longer breaks a fresh scaffold on the declared one.
- `dude doctor` compares `rustc --version` with that `rust-version` and fails the row below it, pointing at `rustup update`. It only checked that `rustc` existed.
- `--database sqlite` moves `rusqlite` from 0.32 to 0.44, with no change to the code that uses it.
