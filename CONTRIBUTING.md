# Building and testing Dublaj

Read the [personal use license](LICENSE) before contributing. Individuals can propose changes under the same terms. If you want to install the app, follow the [user guide](USER_GUIDE.md) instead.

## Build from source

Use an Apple Silicon Mac running macOS 26.4 or later with Xcode and an SDK that supports the translation and speech APIs below. The release build uses Xcode 27.1.

```sh
git clone https://github.com/feyzilim/dublaj.git
cd dublaj
./build.sh
open build/Dublaj.app
```

The script compiles Swift and C++, generates icons, bundles the Chrome extension and voice assets, and verifies the local signature. To change the output location, pass an app path to `./build.sh`. Set `DUBLAJ_APP` to that path when running the browser test. The optional `DUBLAJ_CACHE` variable points to a reusable Swift module cache.

On the first build, [Mac/build-voice.sh](Mac/build-voice.sh) downloads the [EMA Lightning ONNX export](https://huggingface.co/ozcancelik/ema-lightning-onnx/tree/13c431db0356b2f7fafb1247cd823ec0d777c820), the bundled Turkish text normalizer, their notices and [ONNX Runtime 1.32.0 for Apple Silicon](https://github.com/microsoft/onnxruntime/releases/tag/v1.32.0). It verifies SHA-256 digests before use. Reuse `build/dependencies` or point `DUBLAJ_DEPS` to an existing cache for an offline build. Keep the runtime, model files and generated hashes out of version control.

Dublaj 1.3.0 uses the same version number for the Mac app and Chrome extension. Reload the existing Dublaj card in every Chrome profile after opening the new app. Setup receipts follow the extension version. Test both the packaged host and its installed copy after changing the model layout.

Opening the app installs or updates the local helper, the EMA model and the unpacked extension in `~/Library/Application Support/Dublaj`. To test a new build manually, quit any previous copy and open the new app. If the Chrome files changed, reload the extension at `chrome://extensions` and refresh the YouTube tab.

## Project map

| File | Responsibility |
| --- | --- |
| [Mac/Dublaj.swift](Mac/Dublaj.swift) | Setup guide, downloads, voice previews, preferences and Chrome registration |
| [Mac/Shared.swift](Mac/Shared.swift) | Supported languages, voice matching, model availability and shared settings |
| [Mac/Host.swift](Mac/Host.swift) | Native message handling, speech recognition, translation and chunked mono WAV responses |
| [Mac/LocalVoice.swift](Mac/LocalVoice.swift) | Model verification, Turkish text normalization, sentence boundaries and local speech |
| [Mac/EMA.cpp](Mac/EMA.cpp) | ONNX Runtime sessions, frame alignment and 48 kHz decoding |
| [Mac/Icon.swift](Mac/Icon.swift) | Generation of app and extension icons |
| [Chrome/worker.js](Chrome/worker.js) | Sender checks, native port, request timeouts and settings notifications |
| [Chrome/youtube.js](Chrome/youtube.js) | Source language detection and timed captions for the chosen language |
| [Chrome/timing.js](Chrome/timing.js) | Sentence grouping, timestamps and playback rates |
| [Chrome/player.js](Chrome/player.js) | Audio replacement, player events, queue management and speech fallback |
| [Chrome/capture.js](Chrome/capture.js) | Mono sample collection from the video for local speech recognition |
| [Chrome/popup.js](Chrome/popup.js) | Language selection and per-profile playback controls |

The Mac app uses Apple’s [TranslationSession](https://developer.apple.com/documentation/translation/translationsession), [SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber) and [AVSpeechSynthesizer](https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer). The extension uses [Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging).

The `key` field in the extension manifest is a public key that keeps the extension ID stable. If you change it, update `Dubbing.origin` and the allowed origins in the tests. Never commit a private key. Keep setup requests restricted to the extension popup. Website messages must never be able to select a language, open apps or supply a file path.

## Tests

Timing uses video seconds throughout. The extension sends an optional duration to the host. EMA adjusts whole word durations before decoding when speech is too long, with at most 10% shortening across a phrase. The player measures the resulting WAV, uses up to 720 ms of extra silence and can shift the next start by up to 280 ms when that clip has enough spare time. Each window is fixed on entry. Seeking uses the same window at every playback speed. Small clock errors use pitch-preserving rate corrections.

Run the JavaScript tests with a recent version of Node.js.

```sh
node --test Tests/*.test.cjs
```

For the integration tests, build the app and install Python 3, FFmpeg and Google Chrome for Testing. You also need the Samantha English voice, Turkish and Spanish voices, English speech recognition and English-to-Turkish translation. Install English-to-Spanish translation to exercise the second translation pair.

```sh
python3 Tests/host.py build/Dublaj.app/Contents/Helpers/DublajHost "$(mktemp -d)"
python3 Tests/browser.py
```

- `host.py` checks origin validation, invalid requests, language discovery, both voice engines, multi-frame audio, language detection, speech recognition and silence. It checks Apple fallback in a temporary copy with no model. When the Spanish pack is present, it also checks translation and speech recognition in Spanish before switching back to Turkish.
- `browser.py` creates a temporary extension copy and a separate Chrome for Testing profile. It serves a synthetic video on the loopback interface, switches between EMA and Apple voices, checks the 48 kHz responses for captions and live speech and cleans up its temporary host registration. The production extension has no localhost permission.
- `playback.js` checks audio isolation, pause and resume, seeking in both directions, playback speed, volume, mute, ads, language changes on the same video, navigation, speech fallback and restoration after an error. A six-phrase fixture checks audible starts, completed clips and drift against the planned media timeline at speeds from 0.75× to 2×. It also measures the dubbed waveform during manual playback beyond a partial caption track and after seeking back. A simulated stalled player tests automatic recovery.
- `worker.test.cjs` covers native messaging after idle shutdown and interrupted audio transfers. It checks that an interrupted settings change is never replayed.

The browser test looks in the Playwright cache. If you installed Chrome for Testing elsewhere, set `CHROME_FOR_TESTING` to the full path of its executable.

## Check a Mac release

1. Verify the bundle version against `Dubbing.version` and the Chrome manifest against `Dubbing.extensionVersion`. Run the tests above.
2. Package the built **Dublaj.app**, [START-HERE.txt](START-HERE.txt), [USER_GUIDE.md](USER_GUIDE.md) and [LICENSE](LICENSE) in the Mac ZIP. Include the third-party licenses in the app. Keep developer dependencies, local preferences and recordings out of the ZIP.
3. Unpack it into an empty folder and run `codesign --verify --deep --strict Dublaj.app`. A valid local signature does not establish Apple notarization. State the signing status in the release notes and the user guide.
4. In an isolated setup, select Turkish and **EMA Lightning · Local AI**. Verify the extension handshake, quit the Mac app and check that Chrome still receives Turkish audio. Try a macOS voice as well.
5. Publish the ZIP and its SHA-256 digest together. Check the download link without authentication and compare the downloaded ZIP to the tested copy.

## Propose a change

Open a pull request from a branch in your fork. Describe what changed, how you tested it and any user-visible limitations. Update the English documentation if the setup or controls changed. Keep generated audio, local preferences, credentials and compiled applications out of the repository.

For bug reports, include your macOS and Chrome versions, the selected language, what you expected and steps to reproduce the problem. Omit private video links, cookies, signed caption URLs and personal recordings.
