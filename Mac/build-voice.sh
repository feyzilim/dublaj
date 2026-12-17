#!/bin/bash
# Run by build.sh. No downloads, Python, or external programs at playback time.
set -euo pipefail
cache="$1"
app="$2"
deps="$3"
model="$app/Resources/EMA"
mkdir -p "$deps/ema" "$app/Frameworks" "$model/Licenses"
digest() { shasum -a 256 "$1" | cut -d ' ' -f 1; }
fetch() {
    local url="$1" path="$2" expected="$3"
    if [[ -f "$path" && "$(digest "$path")" == "$expected" ]]; then return; fi
    printf 'Fetching %s\n' "$(basename "$path")" >&2
    curl --fail --silent --show-error --location --proto '=https' --retry 2 --max-time 600 -o "$cache/fetch" "$url"
    if [[ "$(digest "$cache/fetch")" != "$expected" ]]; then
        printf 'SHA-256 mismatch: %s\n' "$url" >&2
        exit 1
    fi
    mv "$cache/fetch" "$path"
}
# Pin both the exporter revision and the independent file hashes.
modelBase="https://huggingface.co/ozcancelik/ema-lightning-onnx/resolve/13c431db0356b2f7fafb1247cd823ec0d777c820"
while read -r hash path; do
    name="$(basename "$path")"
    fetch "$modelBase/$path" "$deps/ema/$name" "$hash"
    case "$path" in
        LICENSE|NOTICE|licenses/*) cp "$deps/ema/$name" "$model/Licenses/$name";;
        *) cp "$deps/ema/$name" "$model/$name";;
    esac
done <<'MODELS'
ad5d4885b5d218f63d976a6e562334ea0194aec54847a6c6482d328e784089f0 text.onnx
958364217360cecaa92dc5ff2170d19f3c9f6995fd5e61241ea4068971a46a59 sound.onnx
396c06a8e5711fd40bfd2c3f4f33851feb2ad07a86485833844e0ae8ff637b17 decoder.onnx
76627201405723633f5319a208ed7dea63c42acbf3ca997671bccdca9d9186b2 meta.json
2614bcf15b4546249d49474c029420a4a611daf9e9a0c596cc852bd16cdecc89 normalizer.wasm
5c9817c129b98e7bb966bca028c43c19107102ef8e03fe799bffb4354f4ef015 LICENSE
498684f051de6523c86c08b6f182f2d69b65df873ed260b96dbe802be4df94d3 NOTICE
978e0b5c33ecb5d89970e035727cd70f1d76a18e21de8ea7b37596d6424c0d81 licenses/normalizer-tr-THIRD_PARTY_NOTICES.md
MODELS

dist=onnxruntime-osx-arm64-1.32.0
fetch "https://github.com/microsoft/onnxruntime/releases/download/v1.32.0/$dist.tgz" \
    "$deps/$dist.tgz" 8ddca23f532b9d4fbb279ba9b08dab6c0ac94fdc9aec2eb44a1db7049216c043
tar -xzf "$deps/$dist.tgz" -C "$cache" "$dist/include" "$dist/LICENSE" "$dist/ThirdPartyNotices.txt" \
    "$dist/Privacy.md" "$dist/lib/libonnxruntime.1.32.0.dylib"
ort="$cache/$dist"
for item in LICENSE ThirdPartyNotices.txt Privacy.md; do
    cp "$ort/$item" "$model/Licenses/onnxruntime-$item"
done
lib="$app/Frameworks/libonnxruntime.1.dylib"
cp "$ort/lib/libonnxruntime.1.32.0.dylib" "$lib"
codesign -f -s - --identifier com.microsoft.onnxruntime "$lib"
# Bake checksums into both executables, including the locally signed library.
{
    echo 'enum VoiceFiles { static let sha256 = ['
    for item in "$model"/*.onnx "$model"/{meta.json,normalizer.wasm} "$lib"; do
        printf '    "%s": "%s",\n' "$(basename "$item")" "$(digest "$item")"
    done
    echo '] }'
} > "$cache/VoiceFiles.swift"
clang++ -target arm64-apple-macosx26.4 -O3 -std=c++17 -I"$ort/include" -c Mac/EMA.cpp -o "$cache/EMA.o"
