import Foundation
import AVFoundation
import Translation
import Speech
import Darwin
import NaturalLanguage
import AppKit

private struct Failure: Error {
    let message: String
    init(_ message:String) { self.message = message }
}

// Each utterance has its own capture object. The synthesizer can deliver a final
// zero-frame buffer on a different queue, including after a cancellation.
private final class Recording: @unchecked Sendable {
    private let lock = NSLock()
    private var completion: CheckedContinuation<Data, Error>?
    private var pcm = [Int16]()
    private var sampleRate = 0
    init(_ completion: CheckedContinuation<Data, Error>) { self.completion = completion }
    func receive(_ raw: AVAudioBuffer?) {
        lock.lock()
        defer { lock.unlock() }
        guard let done = completion else { return }
        guard let buffer = raw as? AVAudioPCMBuffer else {
            completion = nil
            done.resume(throwing: Failure("Ses üretimi zaman aşımına uğradı."))
            return
        }
        let n = Int(buffer.frameLength)
        if n == 0 {
            completion = nil
            guard sampleRate > 0, let first = pcm.firstIndex(where:{ abs(Int($0)) > 48 }),
                  let last = pcm.lastIndex(where:{ abs(Int($0)) > 48 }) else {
                done.resume(throwing:Failure("Mac boş bir ses döndürdü."))
                return
            }
            let samples = pcm[max(0, first - sampleRate/50)..<min(pcm.count,last + sampleRate/14)]
            done.resume(returning:.monoWAV(samples,rate:sampleRate))
            return
        }
        guard pcm.count + n <= 4_800_000 else {
            completion = nil
            done.resume(throwing:Failure("Ses parçası çok uzun."))
            return
        }
        sampleRate = Int(buffer.format.sampleRate)
        let step = buffer.stride
        if let floats = buffer.floatChannelData?[0] {
            for i in 0..<n { pcm.append(Int16(max(-1,min(1,floats[i*step])) * 32767)) }
        } else if let shorts = buffer.int16ChannelData?[0] {
            for i in 0..<n { pcm.append(shorts[i*step]) }
        } else {
            completion = nil
            done.resume(throwing:Failure("Desteklenmeyen ses biçimi."))
        }
    }
}

@MainActor private final class Engine {
    private var synth = AVSpeechSynthesizer()
    private var translator: TranslationSession?
    private var translationTarget: String?
    func translate(_ input:String, to target:OutputLanguage) async throws -> String {
        if translationTarget != target.id || translator == nil {
            guard let choice=await Dubbing.option(target), choice.ready else {
                throw Failure("Dublaj’ı açıp "+target.name+" dil paketini indirin.")
            }
            translator = TranslationSession(installedSource:Dubbing.source, target:target.language, preferredStrategy:choice.strategy)
            translationTarget=target.id
        }
        guard let translator else { throw Failure("Çeviri başlatılamadı.") }
        let result = try await translator.translate(input)
        let translated = result.targetText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !translated.isEmpty else { throw Failure("Çeviri alınamadı.") }
        return translated
    }
    func speak(_ text:String, voice:AVSpeechSynthesisVoice) async throws -> Data {
        // Some system voices end long writes after a few sentences. Split at
        // natural boundaries and join PCM, never concatenating RIFF headers.
        var remaining = text[...]
        var joined = Data()
        while !remaining.isEmpty {
            var end = remaining.endIndex
            if remaining.count > 155 {
                let region = remaining.prefix(155)
                let cut = region.lastIndex(where:{ ".!?…？！。؟।".contains($0) })
                    ?? region.lastIndex(where:{ ", ،、，".contains($0) })
                end = cut.map { region.index(after:$0) } ?? region.endIndex
            }
            let part = String(remaining[..<end]).trimmingCharacters(in:.whitespacesAndNewlines)
            remaining = remaining[end...]
            if part.isEmpty { continue }
            let audio = try await single(part,voice:voice)
            if joined.isEmpty { joined = audio }
            else {
                guard joined[24..<28] == audio[24..<28] else { throw Failure("Ses hızı değişti.") }
                let rate = audio.withUnsafeBytes { $0.loadUnaligned(fromByteOffset:24,as:UInt32.self) }
                joined.append(Data(count:2 * Int(rate/12)))
                joined.append(audio.dropFirst(44))
            }
        }
        guard joined.count > 44 else { throw Failure("Ses üretilemedi.") }
        for (i, size) in [(4, joined.count-8),(40, joined.count-44)] {
            var bytes = Data()
            bytes.put(UInt32(size))
            joined.replaceSubrange(i..<(i+4),with:bytes)
        }
        return joined
    }
    private func single(_ text:String, voice:AVSpeechSynthesisVoice) async throws -> Data {
        let sentence = Dubbing.utterance(text,voice:voice)
        do {
            return try await withCheckedThrowingContinuation { cont in
                let sink = Recording(cont)
                synth.write(sentence) { buffer in sink.receive(buffer) }
                DispatchQueue.global().asyncAfter(deadline: .now()+12) { [weak sink] in sink?.receive(nil) }
            }
        } catch {
            synth.stopSpeaking(at:.immediate)
            synth = AVSpeechSynthesizer()
            throw error
        }
    }
}

private func recognize(_ bytes:Data) async throws -> String {
    guard bytes.count >= 4_000, bytes.count <= 480_000, bytes.count % 2 == 0,
          let fmt = AVAudioFormat(commonFormat:.pcmFormatInt16,sampleRate:16_000,channels:1,interleaved:false),
          let audio = AVAudioPCMBuffer(pcmFormat:fmt,frameCapacity:AVAudioFrameCount(bytes.count/2)),
          let dst = audio.int16ChannelData?[0] else { throw Failure("Geçersiz ses örneği.") }
    audio.frameLength = audio.frameCapacity
    _ = bytes.copyBytes(to:UnsafeMutableBufferPointer(start:dst,count:bytes.count/2))
    let module = Dubbing.speechModule()
    guard await Dubbing.hasSpeech() else { throw Failure("Dublaj uygulamasından konuşma tanımayı yükleyin.") }
    let analyzer = SpeechAnalyzer(modules:[module],options:.init(priority:.userInitiated,modelRetention:.whileInUse))
    let output = Task<String, Error> {
        var lines = [String]()
        for try await result in module.results where result.isFinal {
            lines.append(String(result.text.characters))
        }
        return lines.joined(separator:" ").trimmingCharacters(in:.whitespacesAndNewlines)
    }
    let stream = AsyncStream<AnalyzerInput> { sink in
        sink.yield(AnalyzerInput(buffer:audio))
        sink.finish()
    }
    do {
        _ = try await analyzer.analyzeSequence(stream)
        try await analyzer.finalizeAndFinishThroughEndOfInput()
        return try await output.value
    } catch {
        output.cancel()
        await analyzer.cancelAndFinishNow()
        throw error
    }
}

private struct Request: Decodable {
    let id: Int
    let op: String
    let text: String?
    let pcm: String?
    let lang: String?
    let voice: String?
    let target: String?
    let version: String?
    let seconds: Double?
}

@main struct Host {
    static func read(_ count:Int) -> Data? {
        var data = Data()
        while data.count < count {
            let part = FileHandle.standardInput.readData(ofLength:count-data.count)
            guard !part.isEmpty else { return nil }
            data.append(part)
        }
        return data
    }
    private static func next() -> Request? {
        guard let header = read(4) else { return nil }
        let n = Int(header.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
        guard n > 0 && n <= 780_000, let body = read(n) else { return nil }
        return try? JSONDecoder().decode(Request.self,from:body)
    }
    static func send(_ packet:[String:Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject:packet), data.count < 1_048_576 else { exit(2) }
        var frame = Data()
        frame.put(UInt32(data.count)); frame.append(data)
        do { try FileHandle.standardOutput.write(contentsOf:frame) } catch { exit(0) }
    }
    // Only the extension popup can request setup. Never accept a path,
    // URL, launch argument or command from a page.
    @MainActor private static func showSetup(_ target:OutputLanguage) async throws {
        let ws=NSWorkspace.shared
        let fm=FileManager.default
        let candidates=[fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications/Dublaj.app"),
                        URL(fileURLWithPath:"/Applications/Dublaj.app"),
                        ws.urlForApplication(withBundleIdentifier:"local.dublaj.app")].compactMap{$0}
        guard let app=candidates.first(where:{Bundle(url:$0)?.bundleIdentifier=="local.dublaj.app"}) else {
            throw Failure("Mac’te Dublaj’ı açıp "+target.name+" dilini seçin.")
        }
        try target.id.write(to:Dubbing.request,atomically:true,encoding:.utf8)
        _ = try await ws.openApplication(at:app,configuration:NSWorkspace.OpenConfiguration())
    }
    @MainActor static func main() async {
        guard CommandLine.arguments.count > 1, CommandLine.arguments[1] == Dubbing.origin else { exit(1) }
        signal(SIGPIPE, SIG_IGN)
        let installedHost=URL(fileURLWithPath:CommandLine.arguments[0]).deletingLastPathComponent().standardizedFileURL.path == Dubbing.root.path
        let engine = Engine()
        while let q = await Task.detached(operation:{next()}).value {
            do {
                if installedHost && q.version==Dubbing.extensionVersion && !FileManager.default.fileExists(atPath:Dubbing.pulse.path) {
                    try? Data().write(to:Dubbing.pulse,options:.atomic)
                }
                let current=Dubbing.current
                let target:OutputLanguage
                if let requested=q.target {
                    guard let language=OutputLanguage.find(requested) else {throw Failure("Dil desteklenmiyor.")}
                    target=language
                } else {target=current}
                if q.op=="profile" {
                    send(["id":q.id,"ok":true,"target":current.id,"name":current.name,"code":current.code,"selection":current.chosenVoice])
                    continue
                }
                if q.op == "language", let text = q.text, text.count <= 180 {
                    let detector = NLLanguageRecognizer()
                    detector.processString(text)
                    let score = detector.languageHypotheses(withMaximum:3)[.english] ?? 0
                    send(["id":q.id,"ok":true,"english":score >= 0.80])
                    continue
                }
                let selected=q.voice ?? target.chosenVoice
                let useEMA=LocalVoice.selected(target,selected)
                if ["status","catalog","choose"].contains(q.op) {
                    let aiReady = useEMA ? await LocalVoice.shared.prepare() : false
                    let label = aiReady ? LocalVoice.name : target.voice(selected).map {Dubbing.label($0)} ?? ""
                    let choice=await Dubbing.option(target)
                    if q.op=="choose" {
                        guard let choice, !label.isEmpty else {throw Failure("Mac bu dili desteklemiyor.")}
                        if !choice.ready {
                            guard installedHost else {throw Failure("Dil paketi yüklü değil.")}
                            try await showSetup(target)
                            send(["id":q.id,"ok":true,"setup":true,"name":target.name])
                            continue
                        }
                        guard installedHost else {throw Failure("Kurulu Dublaj uygulamasını kullanın.")}
                        try Dubbing.save(target)
                    }
                    var reply:[String:Any]=["id":q.id,"ok":true,"target":target.id,"name":target.name,
                          "code":target.code,"selection":selected,"voice":label,"fallback":useEMA && !aiReady,
                          "extensionVersion":Dubbing.extensionVersion,
                          "translate":choice?.ready ?? false,"asr":await Dubbing.hasSpeech(),"version":Dubbing.version]
                    if q.op=="catalog" {reply["languages"]=await Dubbing.catalog().map(\.info)}
                    send(reply)
                    continue
                }
                var source = ""
                if q.op == "listen", let raw = q.pcm, let data = Data(base64Encoded:raw) {
                    source = try await recognize(data)
                    if source.isEmpty { send(["id":q.id,"ok":true,"silent":true]); continue }
                } else if q.op == "render", let input = q.text, q.lang == target.id || q.lang == "en" {
                    source = input.trimmingCharacters(in:.whitespacesAndNewlines)
                } else { throw Failure("Geçersiz istek.") }
                guard !source.isEmpty, source.utf8.count <= 1600 else { throw Failure("Geçersiz cümle uzunluğu.") }
                let text = q.lang == target.id && q.op == "render" ? source : try await engine.translate(source,to:target)
                let audio:Data, label:String
                // Both captioned speech and live recognition use the same engine.
                // Never mix two voices within a cue or return an empty success.
                let window=q.seconds.flatMap { (0.25...20).contains($0) ? $0 : nil } ?? 0
                if useEMA, let local=try? await LocalVoice.shared.speak(text,seconds:window) {
                    audio=local
                    label=LocalVoice.name
                } else {
                    guard let voice=target.voice(selected) else { throw Failure("Mac’te "+target.name+" bir ses seçin.") }
                    audio=try await engine.speak(text,voice:voice)
                    label=Dubbing.label(voice)
                }
                // Chrome accepts at most one MiB per native frame.
                for start in stride(from:0,to:audio.count,by:510_000) {
                    let end = min(audio.count,start+510_000)
                    send(["id":q.id,"ok":true,"text":text,"source":source,
                          "voice":label,"fallback":useEMA && label != LocalVoice.name,
                          "part":audio.subdata(in:start..<end).base64EncodedString(),
                          "more":end<audio.count])
                }
            } catch {
                send(["id":q.id,"ok":false,"error":(error as? Failure)?.message ?? "macOS işlemi tamamlayamadı. Dublaj uygulamasını kontrol edin."])
            }
        }
    }
}
