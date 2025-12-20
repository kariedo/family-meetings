#!/bin/sh

set -e

# cd to the directory this script is in
cd "$(dirname "$0")"

# Add cargo bin to PATH if it exists (for wasm-pack)
if [ -d "$HOME/.cargo/bin" ]; then
  export PATH="$HOME/.cargo/bin:$PATH"
fi

# Ensure rustup's toolchain is used (not brew's rust)
if command -v rustup >/dev/null 2>&1; then
  export RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}"
  export CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}"

  # Get the active toolchain's bin directory and add it to PATH
  RUSTUP_TOOLCHAIN_BIN="$(rustup which rustc 2>/dev/null | xargs dirname)"
  if [ -n "$RUSTUP_TOOLCHAIN_BIN" ]; then
    export PATH="$RUSTUP_TOOLCHAIN_BIN:$PATH"
  fi
fi

OUTDIR="../public/e2ee/wasm-pkg"

# This example requires to *not* create ES modules, therefore we pass the flag
# `--target no-modules`
wasm-pack build --target no-modules --out-dir "$OUTDIR"
