<p align="center"><img src="Chrome/icon128.png" width="88" height="88" alt="Dublaj waveform"></p>

# Dublaj — YouTube video translator for Mac

Dublaj pairs a YouTube dubbing extension for Chrome with a Mac app. Listen to English tutorials, lectures and interviews in up to 24 languages, including Turkish and Spanish.

Choose the built-in **EMA Lightning** AI voice for Turkish or use a macOS voice. The voice pauses when you pause YouTube. Translation and speech run on your Mac, with no subscription or API key.

**Apple Silicon · macOS 26.4 or later · Google Chrome**

[**Download Dublaj 1.3.0 for Mac**](https://github.com/feyzilim/dublaj/releases/download/v1.3.0/Dublaj-1.3.0-macOS-arm64.zip) · [User guide](USER_GUIDE.md) · [Build and test](CONTRIBUTING.md) · [Release notes](https://github.com/feyzilim/dublaj/releases/tag/v1.3.0)

The ZIP includes the Mac app, the Turkish AI model, the Chrome extension and a [quick start guide](START-HERE.txt). No Terminal, Python, Xcode or separate model download is required. The app is locally signed and has no Apple notarization. [Read the first-launch instructions](USER_GUIDE.md#first-launch-on-macos) if macOS blocks it. Chrome requires Developer mode for this unpacked extension.

> **Personal use only.** Commercial and organizational use is prohibited. Read the [Dublaj Personal Use License](LICENSE) before installing.

## How to translate YouTube videos in Chrome

1. **Open the app.** Unzip the download, move **Dublaj** to Applications and open it. You can switch the setup guide between English and Turkish with the globe button.
2. **Pick a voice.** For Turkish AI dubbing, select **Turkish** and choose **EMA Lightning · Local AI** under **Voice**. **Automatic** uses a macOS voice. Click **Listen** to compare them, then **Continue**.
3. **Prepare your Mac.** Download any missing Apple translation packs when prompted. English speech recognition is optional for videos without usable captions.
4. **Connect Chrome.** Click **Open Chrome**, turn on **Developer mode** at `chrome://extensions` and click **Load unpacked**. In Dublaj, click **Show in Finder**. Drag the highlighted **Chrome** folder into the file picker and click **Select**. Repeat once per Chrome profile. See [Chrome’s illustrated instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

When you see **Ready to listen**, click **Open YouTube** or reload an existing YouTube tab. You can close the Mac app.

To watch an English YouTube video in Turkish, leave **Dub language** set to **Turkish** and press Play. You can switch between Turkish and the original audio at any time by clicking **TR** on the video.

**Upgrading from 1.2.0 or earlier?** Replace the app, open it once, then [reload Dublaj in each Chrome profile](USER_GUIDE.md#update-dublaj). Both the app and extension should show **1.3.0**. Refresh any open YouTube tabs.

## What changed in 1.3.0

Long Turkish translations can sound rushed in a short subtitle. EMA Lightning now adjusts word timing as it speaks. The player uses nearby pauses to fit longer sentences and corrects small delays gradually. On videos without subtitles, Dublaj listens for shorter pauses to start translating sooner. Live translation still runs a few seconds behind.

## Supported languages and voices

**EMA Lightning** provides one Turkish narrator for translated subtitles and speech recognized from video audio. The Chrome popup shows **Mac connected · EMA Lightning** when it is ready. If the model cannot load, Dublaj tries an available Turkish system voice. All other languages use macOS voices.

Choose **Dub language** in the Chrome extension to switch languages during a video. The Mac app lets you pick and preview a different voice for each language. If a language needs a download, Dublaj opens the setup screen.

The catalog includes up to 25 choices across 24 languages. The list on your Mac depends on the available Apple voices and translation models.

Arabic, Chinese (Simplified and Traditional), Danish, Dutch, Finnish, French, German, Hebrew, Hindi, Indonesian, Italian, Japanese, Korean, Malay, Norwegian Bokmål, Polish, Portuguese, Russian, Spanish, Swedish, Thai, Turkish, Ukrainian and Vietnamese.

## Frequently asked questions

### Can I use Dublaj when YouTube auto dubbing is unavailable?

Yes. Dublaj generates the voice on your Mac as you watch. For example, you can follow a coding tutorial in Turkish even if the creator only published an English audio track. The original video stays unchanged.

### How does Dublaj translate YouTube subtitles?

If the video already has subtitles in your language, Dublaj reads them aloud. Otherwise, it groups English captions into phrases, translates them and times the speech to the video. The voice follows along when you change speed, skip ahead or rewind. Turn on **Show translated captions** to read along.

### Can I translate a YouTube video without captions?

Yes. Install **English speech recognition** in the Mac app’s **Setup guide**. When captions are missing, Dublaj recognizes speech from the video and translates it on your Mac. This mode runs a few seconds behind and may cut off the last words of a clip.

### Can I turn off automatic dubbing?

Turn off **Dub automatically**. Play a video, click Dublaj in the Chrome toolbar and choose **Start dubbing**. You can leave the Mac app closed. Chrome starts the local voice helper when needed. The selected voice replaces the entire soundtrack, including music and effects. Use the [playback controls](USER_GUIDE.md#playback-controls) to switch back at any time.

## Privacy and limitations

Dublaj processes captions and audio locally. It requires no account, microphone access or screen recording permission. You still need an internet connection to stream YouTube and download Apple language packs.

Speech recognition, captions and automatic translations can make mistakes, particularly with names and overlapping dialogue. See the [troubleshooting guide](USER_GUIDE.md#troubleshooting) if the voice is delayed or a language is missing.

## License

The source is public under the [Dublaj Personal Use License 1.0](LICENSE). Individuals may use, study and modify the software for personal, noncommercial purposes and share source code under the same terms. The license prohibits commercial and organizational use, redistribution of compiled copies and offering the software as a service.

The project is **source-available**. The commercial restriction places it outside the [Open Source Definition](https://opensource.org/osd).

The local voice uses [EMA Lightning](https://github.com/canberk7/ema-lightning), its [ONNX export](https://huggingface.co/ozcancelik/ema-lightning-onnx), [normalizer-tr](https://github.com/erdemtuna/normalizer-tr) and [ONNX Runtime](https://github.com/microsoft/onnxruntime). These components retain their own licenses. The Mac app includes their notices in `Contents/Resources/EMA/Licenses`.
