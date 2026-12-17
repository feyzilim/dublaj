#pragma once
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
// One serialized synthesizer. Errors never cross the C ABI.
void *DublajEMACreate(const char *library, const char *models);
void DublajEMAFree(void *engine);
size_t DublajEMASpeak(void *engine, const int64_t *letters, size_t length, double seconds,
                      float *output, size_t capacity);
#ifdef __cplusplus
}
#endif
