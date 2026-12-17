import Foundation
import AVFoundation
import Translation
import Speech

struct OutputLanguage: Identifiable, Equatable, Sendable {
    let id: String
    let localeID: String
    let sample: String
    init(_ id: String,_ localeID: String,_ sample: String) {
        self.id=id; self.localeID=localeID; self.sample=sample
    }
    static let turkish=Self("tr","tr-TR","Merhaba. Videoyu durdurduğunuzda ben de duracağım.")
    static let all: [Self] = [
        turkish,
        Self("de","de-DE","Hallo! Wenn du das Video anhältst, halte ich auch an."),
        Self("ar","ar-AE","مرحبًا، سأتوقف عن الكلام عندما توقف الفيديو."),
        Self("zh-Hans","zh-Hans-CN","你好，暂停视频时，我也会暂停。"),
        Self("zh-Hant","zh-Hant-TW","你好，暫停影片時，我也會暫停。"),
        Self("da","da-DK","Hej! Når du sætter videoen på pause, holder jeg også pause."),
        Self("id","id-ID","Halo! Saat kamu menjeda video, saya juga akan berhenti."),
        Self("nl","nl-NL","Hallo! Als je de video pauzeert, pauzeer ik ook."),
        Self("fi","fi-FI","Hei! Kun keskeytät videon, minäkin pidän tauon."),
        Self("fr","fr-FR","Bonjour ! Quand vous mettez la vidéo en pause, je m’arrête aussi."),
        Self("hi","hi-IN","नमस्ते। जब आप वीडियो रोकेंगे, तो मेरी आवाज़ भी रुक जाएगी।"),
        Self("he","he-IL","שלום, כשתעצרו את הסרטון גם אני אעצור."),
        Self("es","es-ES","Hola. Cuando pauses el vídeo, yo también haré una pausa."),
        Self("sv","sv-SE","Hej! När du pausar videon pausar jag också."),
        Self("it","it-IT","Ciao! Quando metti in pausa il video, mi fermo anch’io."),
        Self("ja","ja-JP","こんにちは。動画を一時停止すると、私も話すのをやめます。"),
        Self("ko","ko-KR","안녕하세요. 영상을 일시 정지하면 저도 멈춥니다."),
        Self("pl","pl-PL","Cześć! Gdy zatrzymasz film, ja też się zatrzymam."),
        Self("ms","ms-MY","Hai! Apabila anda menjeda video, saya juga akan berhenti."),
        Self("nb","nb-NO","Hei! Når du setter videoen på pause, tar jeg også en pause."),
        Self("pt","pt-BR","Olá! Quando você pausar o vídeo, eu também vou parar."),
        Self("ru","ru-RU","Здравствуйте! Когда вы поставите видео на паузу, я тоже остановлюсь."),
        Self("th","th-TH","สวัสดี เมื่อคุณหยุดวิดีโอชั่วคราว เสียงของฉันก็จะหยุดด้วย"),
        Self("uk","uk-UA","Вітаю! Коли ви поставите відео на паузу, я теж зупинюся."),
        Self("vi","vi-VN","Xin chào! Khi bạn tạm dừng video, tôi cũng sẽ dừng lại.")
    ]
    static func find(_ id: String?) -> Self? { all.first { $0.id == id } }
    var language: Locale.Language { Locale.Language(identifier:localeID) }
    var code: String { id.hasPrefix("zh") ? (id == "zh-Hans" ? "简中" : "繁中") : id.uppercased() }
    var name: String {
        if id == "zh-Hans" {return "Çince (Basitleştirilmiş)"}
        if id == "zh-Hant" {return "Çince (Geleneksel)"}
        if id == "nl" {return "Hollandaca"}
        return Locale(identifier:"tr-TR").localizedString(forLanguageCode:id) ?? id
    }
    var native: String {
        if id == "zh-Hans" {return "简体中文"}
        if id == "zh-Hant" {return "繁體中文"}
        return Locale(identifier:localeID).localizedString(forLanguageCode:id) ?? name
    }
    var menu: String { name.lowercased() == native.lowercased() ? name : name+" · "+native }
    func matches(_ v:AVSpeechSynthesisVoice) -> Bool {
        if v.voiceTraits.contains(.isNoveltyVoice) || v.voiceTraits.contains(.isPersonalVoice) {return false}
        let tag=v.language.lowercased()
        if id == "zh-Hans" { return tag=="zh-cn" || tag.contains("hans") }
        if id == "zh-Hant" { return tag=="zh-tw" || tag.contains("hant") }
        return tag.split(separator:"-").first.map(String.init)==id
    }
    var voices:[AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices().filter(matches).sorted { a,b in
            let aSystem=a.identifier.hasPrefix("com.apple.voice."), bSystem=b.identifier.hasPrefix("com.apple.voice.")
            if aSystem != bSystem {return aSystem}
            if a.quality != b.quality { return a.quality.rawValue > b.quality.rawValue }
            if (a.language==localeID) != (b.language==localeID) { return a.language==localeID }
            return a.name > b.name
        }
    }
    var preference: URL { Dubbing.root.appendingPathComponent(id=="tr" ? "voice.txt" : "voice-"+id+".txt") }
    var chosenVoice: String { (try? String(contentsOf:preference,encoding:.utf8)) ?? "" }
    func voice(_ selected:String?=nil) -> AVSpeechSynthesisVoice? {
        let saved=selected ?? chosenVoice, list=voices
        return list.first { $0.identifier==saved } ?? list.first
    }
}

struct LanguageOption: Identifiable {
    let target: OutputLanguage
    let strategy: TranslationSession.Strategy
    let ready: Bool
    var id:String { target.id }
    var info:[String:Any] {
        ["id":id,"name":target.name,"menu":target.menu,"code":target.code,"ready":ready]
    }
}

enum Dubbing {
    static let version = "1.2.0"
    // A Mac-only update keeps the existing Chrome installation and setup receipt.
    static let extensionVersion = "1.1.1"
    static let origin = "chrome-extension://okanldlpaipgoeekhkfllfmdcbiojjhl/"
    static let host = "local.dublaj.mac"
    static let source = Locale.Language(identifier: "en-US")
    static let english = Locale(identifier: "en-US")
    static let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    static let root = base.appendingPathComponent("Dublaj")
    static let chrome = root.appendingPathComponent("Chrome")
    static let settings = root.appendingPathComponent("target.txt")
    static let request = root.appendingPathComponent("setup-language.txt")
    static let pulse = root.appendingPathComponent("connected-"+extensionVersion)
    static let completed = root.appendingPathComponent("setup-complete-"+extensionVersion)
    static var current:OutputLanguage {
        OutputLanguage.find(try? String(contentsOf:settings,encoding:.utf8)) ?? .turkish
    }
    static func save(_ target:OutputLanguage,voice:String?=nil) throws {
        try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true)
        if let voice {try voice.write(to:target.preference,atomically:true,encoding:.utf8)}
        try target.id.write(to:settings,atomically:true,encoding:.utf8)
    }
    static func label(_ v: AVSpeechSynthesisVoice,english:Bool=false) -> String {
        (v.name.components(separatedBy: " (").first ?? v.name)
            + (v.quality == .premium ? " · Premium" : v.quality == .enhanced ? (english ? " · Enhanced":" · Geliştirilmiş") : (english ? " · Standard":" · Standart"))
    }
    static func option(_ target:OutputLanguage) async -> LanguageOption? {
        let quick=await LanguageAvailability(preferredStrategy:.lowLatency).status(from:source,to:target.language)
        let high=await LanguageAvailability(preferredStrategy:.highFidelity).status(from:source,to:target.language)
        guard quick != .unsupported || high != .unsupported else {return nil}
        let strategy:TranslationSession.Strategy = high == .installed || quick == .unsupported ? .highFidelity : .lowLatency
        return LanguageOption(target:target,strategy:strategy,ready:quick == .installed || high == .installed)
    }
    static func catalog() async -> [LanguageOption] {
        let voices=AVSpeechSynthesisVoice.speechVoices()
        var result=[LanguageOption]()
        for t in OutputLanguage.all where t == .turkish || voices.contains(where:t.matches) {
            if let item=await option(t) {result.append(item)}
        }
        return result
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
