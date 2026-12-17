// Native inference for the three graphs in ozcancelik/ema-lightning-onnx.
// Graph layout and coordinate conventions follow the Apache-2.0 export.
// This implementation uses one bounded sentence per call and a single decoder pass.
#define ORT_API_MANUAL_INIT
#include <onnxruntime_cxx_api.h>
#include <dlfcn.h>
#include <algorithm>
#include <cmath>
#include <numeric>
#include <random>
#include <stdexcept>
#include <vector>
#include "EMA.h"

namespace {
// Loading the runtime only when selected keeps system synthesis independent.
// The caller checks the absolute path and the build-time digest before loading.
bool loadRuntime(const char *path) {
    static void *library = dlopen(path, RTLD_LOCAL | RTLD_NOW | RTLD_FIRST);
    if (!library) return false;
    auto base = reinterpret_cast<decltype(&OrtGetApiBase)>(dlsym(library, "OrtGetApiBase"));
    if (!base) return false;
    auto api = base()->GetApi(ORT_API_VERSION);
    if (!api) return false;
    Ort::InitApi(api);
    return true;
}

struct Model {
    Ort::Env env{ORT_LOGGING_LEVEL_ERROR, "Dublaj"};
    Ort::MemoryInfo cpu = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
    Ort::Session text{nullptr}, sound{nullptr}, decoder{nullptr};
    Model(const std::string& folder) {
        env.DisableTelemetryEvents();
        Ort::SessionOptions opts;
        opts.SetIntraOpNumThreads(4);
        opts.SetInterOpNumThreads(1);
        opts.AddConfigEntry("session.intra_op.allow_spinning", "0");
        text = Ort::Session(env, (folder + "/text.onnx").c_str(), opts);
        sound = Ort::Session(env, (folder + "/sound.onnx").c_str(), opts);
        decoder = Ort::Session(env, (folder + "/decoder.onnx").c_str(), opts);
    }
    template<typename T>
    Ort::Value tensor(std::vector<T>& data, std::initializer_list<int64_t> shape) {
        return Ort::Value::CreateTensor<T>(cpu, data.data(), data.size(), shape.begin(), shape.size());
    }
    size_t speak(const int64_t *letters, int64_t length, double seconds, float *out, size_t capacity) {
        std::vector<int64_t> ids(letters, letters + length);
        auto tokens = tensor(ids, {1, length});
        const char *textIn[] = {"ids"}, *textOut[] = {"h", "dur"};
        auto encoded = text.Run(Ort::RunOptions{nullptr}, textIn, &tokens, 1, textOut, 2);
        if (encoded[1].GetTensorTypeAndShapeInfo().GetElementCount() != ids.size()) return 0;
        const auto *dur = encoded[1].GetTensorData<float>();

        // Spaces belong to the previous word. Predicted durations are in 40 ms
        // frames. Assign whole frames at the word level to avoid rounding drift.
        std::vector<int64_t> cw, fw;
        std::vector<float> cg, fg;
        constexpr int64_t hop = 1920, dim = 64;
        struct Word { int64_t start, end, frames; double duration; };
        std::vector<Word> words;
        int64_t natural = 0;
        for (int64_t start = 0, end = 0; start < length; start = end) {
            do { ++end; } while (end < length && ids[end-1] != 2);
            double total = 0;
            for (auto i = start; i < end; ++i) {
                if (!std::isfinite(dur[i])) return 0;
                total += std::max(dur[i], .0001f);
            }
            const auto frames = std::clamp<int64_t>(std::lround(total), 1, 250);
            words.push_back({start, end, frames, total});
            natural += frames;
        }
        // Preserve the model's natural rhythm whenever it fits. In a crowded
        // cue, shorten the longer words at synthesis time by at most ~10%
        // overall. Protect two frames per word and carry fractional changes
        // between words. Never delete a token or truncate the waveform.
        const auto target = seconds > 0 && seconds < 20
            ? std::clamp<int64_t>(std::lround(seconds * 25), (natural * 9 + 9) / 10, natural)
            : natural;
        int64_t flexible = 0, consumed = 0, saved = 0;
        for (const auto& w : words) flexible += std::max<int64_t>(0, w.frames - 2);
        const auto shorten = std::min(natural - target, flexible);
        int64_t word = 0;
        for (const auto& w : words) {
            const auto start = w.start, end = w.end;
            const auto total = w.duration;
            consumed += std::max<int64_t>(0, w.frames - 2);
            const auto cumulative = flexible ? (consumed * shorten + flexible / 2) / flexible : 0;
            const auto frames = w.frames - (cumulative - saved);
            saved = cumulative;
            if ((fw.size() + frames) * hop > capacity) return 0;
            double cursor = 0;
            for (auto i = start; i < end; ++i) {
                const auto d = std::max(dur[i], .0001f);
                cw.push_back(word);
                cg.push_back(start + (end - start) * (cursor + d * .5) / total);
                cursor += d;
            }
            for (int64_t frame = 0; frame < frames; ++frame) {
                fw.push_back(word);
                fg.push_back(start + (end - start) * (double(frame) / frames));
            }
            ++word;
        }
        const int64_t n = fw.size();
        std::vector<float> noise(4 * n * dim);
        std::seed_seq seed(ids.begin(), ids.end());
        std::mt19937 rng(seed);
        std::normal_distribution<float> gaussian;
        for (auto& x : noise) x = gaussian(rng);
        const char *flowIn[] = {"h", "cg", "fg", "cw", "fw", "noise"}, *flowOut[] = {"latents"};
        Ort::Value args[] = {std::move(encoded[0]), tensor(cg, {1,length}), tensor(fg, {1,n}),
                             tensor(cw, {1,length}), tensor(fw, {1,n}), tensor(noise, {1,4,n,dim})};
        auto latents = sound.Run(Ort::RunOptions{nullptr}, flowIn, args, 6, flowOut, 1);
        std::vector<float> z(n * dim);
        if (latents[0].GetTensorTypeAndShapeInfo().GetElementCount() != z.size()) return 0;
        const auto *latent = latents[0].GetTensorData<float>();
        for (int64_t t = 0; t < n; ++t)
            for (int64_t c = 0; c < dim; ++c) z[c*n + t] = latent[t*dim + c];
        auto input = tensor(z, {1,dim,n});
        const char *decIn[] = {"z"}, *decOut[] = {"audio"};
        auto decoded = decoder.Run(Ort::RunOptions{nullptr}, decIn, &input, 1, decOut, 1);
        const auto count = decoded[0].GetTensorTypeAndShapeInfo().GetElementCount();
        if (count != size_t(n * hop) || count > capacity) return 0;
        std::copy_n(decoded[0].GetTensorData<float>(), count, out);
        return count;
    }
};
}

void *DublajEMACreate(const char *library, const char *models) {
    try {
        if (library && models && loadRuntime(library)) return new Model(models);
    } catch (...) {}
    return nullptr;
}
void DublajEMAFree(void *engine) { delete static_cast<Model *>(engine); }
size_t DublajEMASpeak(void *engine, const int64_t *letters, size_t length, double seconds,
                      float *output, size_t capacity) {
    if (!engine || !letters || !length || length > 180 || !output) return 0;
    try { return static_cast<Model *>(engine)->speak(letters, length, seconds, output, capacity); }
    catch (...) { return 0; }
}
