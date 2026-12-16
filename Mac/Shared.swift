import Foundation
import AVFoundation
import Translation
import Speech

enum Dubbing {
    static let origin = "chrome-extension://okanldlpaipgoeekhkfllfmdcbiojjhl/"
    static let host = "local.dublaj.mac"
    static let source = Locale.Language(identifier: "en-US")
    static let target = Locale.Language(identifier: "tr-TR")
    static let english = Locale(identifier: "en-US")
    static let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    static let root = base.appendingPathComponent("Dublaj")
    static let chrome = root.appendingPathComponent("Chrome")
    static let prefs = root.appendingPathComponent("voice.txt")
    static var voices: [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("tr") }
            .sorted { a,b in
                if a.quality != b.quality { return a.quality.rawValue > b.quality.rawValue }
                return a.name > b.name
            }
    }
    static func label(_ v: AVSpeechSynthesisVoice) -> String {
        (v.name.components(separatedBy: " (").first ?? v.name)
            + (v.quality == .premium ? " · Premium" : v.quality == .enhanced ? " · Geliştirilmiş" : " · Standart")
    }
    static func voice(_ selected: String? = nil) -> AVSpeechSynthesisVoice? {
        let saved = selected ?? (try? String(contentsOf: prefs, encoding:.utf8)) ?? ""
        let list = voices
        return list.first { $0.identifier == saved } ?? list.first
    }
    static func strategy() async -> TranslationSession.Strategy? {
        for s: TranslationSession.Strategy in [.highFidelity, .lowLatency] {
            if await LanguageAvailability(preferredStrategy:s).status(from:source,to:target) == .installed { return s }
        }
        return nil
    }
    static func speechModule() -> SpeechTranscriber { SpeechTranscriber(locale:english,preset:.transcription) }
    static func hasSpeech() async -> Bool {
        await SpeechTranscriber.installedLocales.contains { $0.identifier.replacingOccurrences(of:"-",with:"_") == "en_US" }
    }
    static func prepareSpeech() async throws {
        try await AssetInventory.reserve(locale: english)
        if let request = try await AssetInventory.assetInstallationRequest(supporting:[speechModule()]) {
            try await request.downloadAndInstall()
        }
    }
    static func utterance(_ text:String, voice:AVSpeechSynthesisVoice) -> AVSpeechUtterance {
        let sentence = AVSpeechUtterance(string:text)
        sentence.voice = voice
        sentence.rate = AVSpeechUtteranceDefaultSpeechRate
        sentence.preUtteranceDelay = 0
        sentence.postUtteranceDelay = 0
        return sentence
    }
}
