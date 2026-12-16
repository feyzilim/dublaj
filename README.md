<p align="center"><img src="Chrome/icon128.png" width="88" height="88" alt="Dublaj waveform"></p>

# Dublaj

Listen to English YouTube videos in your preferred language. Dublaj replaces the video’s original audio with a voice from your Mac. Pause the video and the voice pauses too. Use the language button on the player to switch back to the original audio.

**Apple Silicon · macOS 26.4 or later · Google Chrome**

[**Download Dublaj 1.1.0 for Mac**](https://github.com/feyzilim/dublaj/releases/download/v1.1.0/Dublaj-1.1.0-macOS-arm64.zip) · [User guide](USER_GUIDE.md) · [Build and test](CONTRIBUTING.md) · [Release notes](https://github.com/feyzilim/dublaj/releases)

> **Personal use only.** Commercial and organizational use is prohibited. Read the [Dublaj Personal Use License](LICENSE) before installing.

## Get started

The download includes the Mac app and Chrome extension. You can install both without Terminal, Xcode or an API key.

1. **Open the app.** Unzip the download, move **Dublaj** to Applications and open it. The app has a local signature and has not been notarized by Apple. If macOS blocks it, review [Apple’s guidance](https://support.apple.com/en-us/102445) and verify the source before continuing.
2. **Choose a language and voice.** Click **Listen** to preview the voice, then **Continue**. The default output language is Turkish. Use the globe button to switch the setup screen between English and Turkish.
3. **Prepare your Mac.** Follow the prompts for any missing language packs. English speech recognition is optional and helps with videos that have no usable captions.
4. **Connect Chrome.** Click **Open Chrome**, turn on **Developer mode** and click **Load unpacked**. In Dublaj, click **Show in Finder**. Drag the selected **Chrome** folder into the file picker and click **Select**. The [illustrated Chrome instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) show where to find the controls.

When you see **Ready to listen**, click **Open YouTube** or reload an existing YouTube tab. Play an English video. You can close the Mac app.

Already using version 1.0? [Update the existing extension](USER_GUIDE.md#update-dublaj) to keep your voice preference.

## Languages

Choose **Dub language** in the Chrome extension to switch languages during a video. The Mac app lets you pick and preview a different voice for each language. If a language needs a download, Dublaj opens the setup screen.

The catalog includes up to 25 choices across 24 languages. The list on your Mac depends on the available Apple voices and translation models.

Arabic, Chinese (Simplified and Traditional), Danish, Dutch, Finnish, French, German, Hebrew, Hindi, Indonesian, Italian, Japanese, Korean, Malay, Norwegian Bokmål, Polish, Portuguese, Russian, Spanish, Swedish, Thai, Turkish, Ukrainian and Vietnamese.

## How it works

- Dublaj first looks for a caption track in the selected language. If one is available, it reads the captions directly.
- Otherwise it groups English captions into phrases, translates them and fits the speech to the video timeline. Seeking, pausing and playback speed changes update the voice track.
- When captions are unavailable, Dublaj can recognize English speech from the video. This mode runs several seconds behind and may miss the last words of a clip.

Translation, speech recognition and voice generation run locally. YouTube streaming and Apple language downloads need an internet connection. Dublaj has no paid API, account requirement or separate translation server. It requests no microphone or screen recording access.

Dublaj replaces the entire original soundtrack, including music and effects. It uses the Apple voice you choose. Speech recognition, captions and automatic translations can make mistakes, particularly with names and overlapping dialogue. See the [user guide](USER_GUIDE.md) for playback controls, privacy details and troubleshooting.

## License

The source is public under the [Dublaj Personal Use License 1.0](LICENSE). Individuals may use, study and modify the software for personal, noncommercial purposes and share source code under the same terms. The license prohibits commercial and organizational use, redistribution of compiled copies and offering the software as a service.

The project is **source-available**. The commercial restriction places it outside the [Open Source Definition](https://opensource.org/osd).
