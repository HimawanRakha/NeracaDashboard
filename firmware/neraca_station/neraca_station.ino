/*
 * CycleSale: sketsa acuan stasiun timbang (ESP32 + HX711, sensor kadar air bila ada).
 *
 * Menunjukkan kewajiban kontrak firmware/README.md:
 *   1. seq naik terus dan disimpan di flash (Preferences), tidak kembali ke nol setelah mati daya.
 *   2. Berat dikirim dalam gram bulat, kadar air dalam persen dengan satu angka di belakang koma.
 *   3. measured_at UTC dari NTP, atau null bila jam belum tersinkron.
 *   4. Hanya bacaan stabil yang dikirim. Setiap bacaan masuk antrean LittleFS dulu, lalu dikirim
 *      hingga 50 butir sekaligus. 201/200/400: hapus dari antrean. 401: tahan. 5xx: coba lagi dengan jeda bertambah.
 *
 * Pustaka: HX711 (bogde), bawaan inti ESP32 (WiFi, HTTPClient, LittleFS, Preferences).
 * Kalibrasi, pita stabil, dan pin disesuaikan dengan alat yang dirakit. Angka di sini hanya titik awal.
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <time.h>
#include "HX711.h"
#include "secrets.h"  // WIFI_SSID, WIFI_PASS, API_URL, API_KEY, STATION_ID — jangan dikomit

#define FW_VERSION "0.5.0"
#define HAS_MOISTURE 1  // isi 0 bila alat ini tidak punya sensor kadar air

const int PIN_DOUT = 16;
const int PIN_SCK = 4;
const float CALIBRATION = 21.37f;        // satuan mentah per gram, dari kalibrasi beban acuan
const long MIN_WEIGHT_G = 50;            // di bawah ini dianggap timbangan kosong
const long STABLE_BAND_G = 20;           // angka dianggap tidak berubah bila naik-turun ≤ 20 g
const int WINDOW = 10;                   // 10 × 200 ms ≈ 2 detik

// Sensor kadar air dua jarum (resistif) untuk kardus dan kertas, dibaca lewat ADC1.
const int PIN_MOISTURE = 34;
const float MIN_MOISTURE = 3.0f;         // di bawah ini jarum dianggap belum ditusukkan
const float STABLE_BAND_PCT = 0.4f;
// Titik kalibrasi: nilai mentah ADC dan kadar air dari alat ukur acuan. WAJIB diganti dengan hasil kalibrasi sendiri.
const float MOIST_RAW[] = { 150, 700, 1500, 2400, 3300 };
const float MOIST_PCT[] = { 0.0f, 6.0f, 10.0f, 15.0f, 25.0f };
const int MOIST_POINTS = sizeof(MOIST_RAW) / sizeof(MOIST_RAW[0]);

const size_t MAX_BATCH = 50;
const char* QUEUE = "/antrean.jsonl";

HX711 scale;
Preferences prefs;
long window_[WINDOW];
int windowPos = 0, windowFill = 0;
long lastSentG = 0;                      // bacaan stabil terakhir yang sudah diantrekan
float moist_[WINDOW];
int moistPos = 0, moistFill = 0;
bool moistSent = false;                  // satu bacaan per tusukan; siap lagi setelah jarum dicabut
bool authFailed = false;
unsigned long nextFlushAt = 0, backoffMs = 2000;

uint32_t nextSeq() {
  uint32_t seq = prefs.getUInt("seq", 0) + 1;
  prefs.putUInt("seq", seq);             // disimpan sebelum dipakai: aman bila daya putus di tengah
  return seq;
}

bool clockSynced() { return time(nullptr) > 1700000000; }

void isoNow(char* out, size_t n) {
  time_t t = time(nullptr);
  struct tm g;
  gmtime_r(&t, &g);
  strftime(out, n, "%Y-%m-%dT%H:%M:%SZ", &g);
}

/** Menambah satu bacaan ke antrean. field: "weight_g" atau "moisture_pct". */
void enqueue(const char* field, const char* value) {
  char at[32] = "null";
  if (clockSynced()) {
    char iso[25];
    isoNow(iso, sizeof iso);
    snprintf(at, sizeof at, "\"%s\"", iso);
  }
  char line[220];
  snprintf(line, sizeof line,
           "{\"station_id\":\"%s\",\"seq\":%lu,\"%s\":%s,\"measured_at\":%s,\"stable\":true,\"fw\":\"%s\"}",
           STATION_ID, (unsigned long)nextSeq(), field, value, at, FW_VERSION);
  File f = LittleFS.open(QUEUE, FILE_APPEND);
  f.println(line);
  f.close();
  Serial.printf("Antre: %s\n", line);
  nextFlushAt = 0;
}

/** Menghapus n baris pertama antrean dengan menulis sisanya ke berkas baru. */
void dropFirst(size_t n) {
  File in = LittleFS.open(QUEUE, FILE_READ);
  File out = LittleFS.open("/antrean.tmp", FILE_WRITE);
  size_t i = 0;
  while (in.available()) {
    String line = in.readStringUntil('\n');
    line.trim();
    if (line.length() == 0) continue;    // dihitung sama dengan flushQueue: baris kosong dilewati
    if (i++ >= n) out.println(line);
  }
  in.close();
  out.close();
  LittleFS.remove(QUEUE);
  LittleFS.rename("/antrean.tmp", QUEUE);
}

void flushQueue() {
  if (authFailed || WiFi.status() != WL_CONNECTED || millis() < nextFlushAt) return;
  File f = LittleFS.open(QUEUE, FILE_READ);
  if (!f || !f.available()) { if (f) f.close(); return; }
  String body = "[";
  size_t count = 0;
  while (f.available() && count < MAX_BATCH) {
    String line = f.readStringUntil('\n');
    line.trim();
    if (line.length() == 0) continue;
    if (count++) body += ",";
    body += line;
  }
  f.close();
  body += "]";

  HTTPClient http;
  http.begin(API_URL);                   // contoh: http://192.168.1.10:3000/api/v1/devices/readings
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + API_KEY);
  int code = http.POST(body);
  String reply = http.getString();
  http.end();

  if (code == 200 || code == 201) {
    // Larik selalu dijawab 200 dengan rincian per butir; 201, 200 (duplikat), dan 400 semuanya keluar dari antrean.
    Serial.printf("Terkirim %u butir: %s\n", (unsigned)count, reply.c_str());
    dropFirst(count);
    backoffMs = 2000;
    nextFlushAt = millis() + 200;
  } else if (code == 400) {
    Serial.printf("Ditolak (400), dibuang dari antrean: %s\n", reply.c_str());
    dropFirst(count);
  } else if (code == 401) {
    Serial.println("Kunci API salah (401). Antrean ditahan sampai kunci diperbaiki dan alat dinyalakan ulang.");
    authFailed = true;
  } else {
    Serial.printf("Server/jaringan gagal (%d). Coba lagi dalam %lu ms.\n", code, backoffMs);
    nextFlushAt = millis() + backoffMs;
    backoffMs = min(backoffMs * 2, 300000UL);
  }
}

void sampleScale() {
  if (!scale.is_ready()) return;
  long g = lround(scale.get_units(1));   // gram bulat
  window_[windowPos] = g;
  windowPos = (windowPos + 1) % WINDOW;
  if (windowFill < WINDOW) { windowFill++; return; }

  long lo = window_[0], hi = window_[0], sum = 0;
  for (int i = 0; i < WINDOW; i++) { lo = min(lo, window_[i]); hi = max(hi, window_[i]); sum += window_[i]; }
  long avg = lround((double)sum / WINDOW);

  if (avg < MIN_WEIGHT_G) { lastSentG = 0; return; }   // timbangan kosong: siap untuk barang berikutnya
  // Satu bacaan per tumpukan, bukan tiap 200 ms.
  if ((hi - lo) <= STABLE_BAND_G && labs(avg - lastSentG) > STABLE_BAND_G) {
    char value[16];
    snprintf(value, sizeof value, "%ld", avg);
    enqueue("weight_g", value);
    lastSentG = avg;
  }
}

/** Nilai mentah ADC menjadi persen, garis lurus di antara dua titik kalibrasi terdekat. */
float toMoisture(float raw) {
  if (raw <= MOIST_RAW[0]) return MOIST_PCT[0];
  for (int i = 1; i < MOIST_POINTS; i++) {
    if (raw <= MOIST_RAW[i]) return MOIST_PCT[i - 1] + (raw - MOIST_RAW[i - 1]) * (MOIST_PCT[i] - MOIST_PCT[i - 1]) / (MOIST_RAW[i] - MOIST_RAW[i - 1]);
  }
  return MOIST_PCT[MOIST_POINTS - 1];
}

void sampleMoisture() {
#if HAS_MOISTURE
  moist_[moistPos] = toMoisture(analogRead(PIN_MOISTURE));
  moistPos = (moistPos + 1) % WINDOW;
  if (moistFill < WINDOW) { moistFill++; return; }

  float lo = moist_[0], hi = moist_[0], sum = 0;
  for (int i = 0; i < WINDOW; i++) { lo = min(lo, moist_[i]); hi = max(hi, moist_[i]); sum += moist_[i]; }
  float avg = sum / WINDOW;

  if (avg < MIN_MOISTURE) { moistSent = false; return; }               // jarum dicabut: siap untuk tusukan berikutnya
  if (!moistSent && (hi - lo) <= STABLE_BAND_PCT) {
    char value[16];
    snprintf(value, sizeof value, "%.1f", avg);
    enqueue("moisture_pct", value);
    moistSent = true;
  }
#endif
}

void setup() {
  Serial.begin(115200);
  prefs.begin("neraca", false);          // nama lama dipertahankan: kalau diganti, seq alat yang sudah dirakit kembali ke nol
  if (!LittleFS.begin(true)) Serial.println("LittleFS gagal dipasang");
  scale.begin(PIN_DOUT, PIN_SCK);
  scale.set_scale(CALIBRATION);
  scale.tare();
#if HAS_MOISTURE
  analogReadResolution(12);
#endif
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  configTime(0, 0, "pool.ntp.org", "time.google.com");           // UTC; tampilan WIB diurus server
  Serial.printf("CycleSale %s, stasiun %s, seq terakhir %u\n", FW_VERSION, STATION_ID, prefs.getUInt("seq", 0));
}

unsigned long lastSample = 0;

void loop() {
  if (millis() - lastSample >= 200) {
    lastSample = millis();
    sampleScale();
    sampleMoisture();
  }
  flushQueue();
}
