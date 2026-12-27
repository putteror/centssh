#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ "$(uname -s)" != Darwin ]]; then
  echo "Run this on a Mac."
  exit 1
fi
if ! xcode-select -p >/dev/null 2>&1; then
  echo "Install Apple's Command Line Tools, then run this file again."
  xcode-select --install
  exit 1
fi
if ! command -v cargo >/dev/null || ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Install Node.js 24 (with npm) and stable Rust, then run this file again."
  echo "https://nodejs.org/   https://rustup.rs/"
  exit 1
fi
node -e 'if (parseInt(process.versions.node) < 22) throw Error("Install Node.js 24")'
case "$(uname -m)" in
  arm64) target=aarch64-apple-darwin ;;
  x86_64) target=x86_64-apple-darwin ;;
  *) echo "Unsupported CPU"; exit 1 ;;
esac
if [[ "$(rustc -vV | awk '/^host:/ {print $2}')" != "$target" ]]; then
  echo "Run in a native Terminal with Rust for $target."
  exit 1
fi
version=$(node -p 'require("./package.json").version')
echo "Building CentSSH $version for $target"
npm ci --ignore-scripts
npm run build
cargo test --locked --release --manifest-path src-tauri/Cargo.toml --features custom-protocol
npm run tauri -- build --target "$target" --bundles app
app="$PWD/src-tauri/target/$target/release/bundle/macos/CentSSH.app"
test -d "$app"
if [[ -z "${APPLE_SIGNING_IDENTITY:-}" ]]; then
  codesign --force --sign - "$app"
fi
codesign --verify --deep --strict "$app"
out=$(mktemp -d "$PWD/CentSSH-Mac.XXXXXX")
mkdir "$out/image"
ditto "$app" "$out/image/CentSSH.app"
ln -s /Applications "$out/image/Applications"
dmg="$out/CentSSH_${version}_$(uname -m).dmg"
hdiutil create -volname "CentSSH $version" -srcfolder "$out/image" -format UDZO "$dmg"
hdiutil verify "$dmg"
(cd "$out" && shasum -a 256 ./*.dmg > SHA256SUMS.txt)
echo "Ready: $dmg"
echo "Drag CentSSH to Applications. Local test build only."
if [[ -z "${CI:-}" ]]; then open "$dmg"; fi
