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

The script compiles the Swift sources, generates the icons, bundles the Chrome extension and license, and verifies the local signature. To change the output location, pass an app path to `./build.sh`. Set `DUBLAJ_APP` to that path when running the browser test. The optional `DUBLAJ_CACHE` variable points to a reusable Swift module cache.

Opening the app installs or updates the local helper and unpacked extension in `~/Library/Application Support/Dublaj`. To test a new build manually, quit any previous copy, open the new app, reload the extension at `chrome://extensions` and refresh the YouTube tab.

## Project map

| File | Responsibility |
| --- | --- |
| [Mac/Dublaj.swift](Mac/Dublaj.swift) | Setup guide, downloads, voice previews, preferences and Chrome registration |
| [Mac/Shared.swift](Mac/Shared.swift) | Supported languages, voice matching, model availability and shared settings |
| [Mac/Host.swift](Mac/Host.swift) | Native message handling, speech recognition, translation and chunked mono WAV responses |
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

Run the JavaScript tests with a recent version of Node.js.

```sh
node --test Tests/*.test.cjs
```

For the integration tests, build the app and install Python 3, FFmpeg and Google Chrome for Testing. You also need the Samantha English voice, Turkish and Spanish voices, English speech recognition and English-to-Turkish translation. Install English-to-Spanish translation to exercise the second translation pair.

```sh
python3 Tests/host.py build/Dublaj.app/Contents/Helpers/DublajHost "$(mktemp -d)"
python3 Tests/browser.py
```

- `host.py` checks origin validation, invalid requests, language discovery, speech synthesis, multi-frame audio, language detection, speech recognition and silence. When the Spanish pack is present, it also checks translation and speech recognition in Spanish before switching back to Turkish.
- `browser.py` creates a temporary extension copy and a separate Chrome for Testing profile. It serves a synthetic video on the loopback interface, overrides language preferences only for the test and cleans up its temporary host registration. The production extension has no localhost permission.
- `playback.js` checks audio isolation, pause and resume, seeking in both directions, playback speed, volume, mute, ads, language changes on the same video, navigation, speech fallback and restoration after an error. It also measures the dubbed waveform during manual playback beyond a partial caption track and after seeking back. A simulated stalled player tests automatic recovery.
- `worker.test.cjs` covers native messaging after idle shutdown and interrupted audio transfers. It checks that an interrupted settings change is never replayed.

The browser test looks in the Playwright cache. If you installed Chrome for Testing elsewhere, set `CHROME_FOR_TESTING` to the full path of its executable.

## Propose a change

Open a pull request from a branch in your fork. Describe what changed, how you tested it and any user-visible limitations. Update the English documentation if the setup or controls changed. Keep generated audio, local preferences, credentials and compiled applications out of the repository.

For bug reports, include your macOS and Chrome versions, the selected language, what you expected and steps to reproduce the problem. Omit private video links, cookies, signed caption URLs and personal recordings.
