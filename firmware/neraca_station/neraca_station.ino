/*
 * NERACA — sketsa acuan stasiun timbang (ESP32 + HX711).
 *
 * Menunjukkan kewajiban kontrak firmware/README.md:
 *   1. seq naik terus dan disimpan di flash (Preferences), tidak kembali ke nol setelah mati daya.
 *   2. Berat dikirim dalam gram bulat.
 *   3. measured_at UTC dari NTP, atau null bila jam belum tersinkron.
 *   4. Hanya bacaan stabil yang dikirim; setiap bacaan masuk antrean LittleFS dulu, lalu dikirim
 *      hingga 50 butir sekaligus. 201/200/400 → hapus dari antrean; 401 → tahan; 5xx → coba lagi dengan jeda bertambah.
 *
 * Pustaka: HX711 (bogde), bawaan inti ESP32 (WiFi, HTTPClient, LittleFS, Preferences).
 * Kalibrasi, pita stabil, dan pin disesuaikan dengan alat yang dirakit.
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <time.h>
#include "HX711.h"
#include "secrets.h"  // WIFI_SSID, WIFI_PASS, API_URL, API_KEY, STATION_ID — jangan dikomit

#define FW_VERSION "0.3.1"

const int PIN_DOUT = 16;
const int PIN_SCK = 4;
const float CALIBRATION = 21.37f;        // satuan mentah per gram, dari kalibrasi beban acuan
const long MIN_WEIGHT_G = 50;            // di bawah ini dianggap timbangan kosong
const long STABLE_BAND_G = 20;           // angka dianggap tidak berubah bila naik-turun ≤ 20 g
const int WINDOW = 10;                   // 10 × 200 ms ≈ 2 detik
const size_t MAX_BATCH = 50;
const char* QUEUE = "/antrean.jsonl";

HX711 scale;
Preferences prefs;
long window_[WINDOW];
int windowPos = 0, windowFill = 0;
long lastSentG = 0;                      // bacaan stabil terakhir yang sudah diantrekan
bool movedSinceSent = false;             // timbangan sempat bergoyang (material diaduk) sejak bacaan terakhir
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

void enqueue(long weightG) {
  char at[32] = "null";
  if (clockSynced()) {
    char iso[25];
    isoNow(iso, sizeof iso);
    snprintf(at, sizeof at, "\"%s\"", iso);
  }
  char line[200];
  snprintf(line, sizeof line,
           "{\"station_id\":\"%s\",\"seq\":%lu,\"weight_g\":%ld,\"measured_at\":%s,\"stable\":true,\"fw\":\"%s\"}",
           STATION_ID, (unsigned long)nextSeq(), weightG, at, FW_VERSION);
  File f = LittleFS.open(QUEUE, FILE_APPEND);
  f.println(line);
  f.close();
  Serial.printf("Antre: %s\n", line);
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

  if (avg < MIN_WEIGHT_G) { lastSentG = 0; movedSinceSent = false; return; }   // timbangan dikosongkan: siap untuk barang berikutnya
  bool stable = (hi - lo) <= STABLE_BAND_G;
  if (!stable && lastSentG > 0) movedSinceSent = true;
  bool changed = labs(avg - lastSentG) > STABLE_BAND_G;
  // Satu bacaan per tumpukan, bukan tiap 200 ms. Setelah material diaduk (timbangan bergoyang lalu diam lagi)
  // bacaan dikirim ulang walau beratnya sama: tanda bagi HP kamera untuk mengambil foto berikutnya.
  if (stable && (changed || movedSinceSent)) {
    enqueue(avg);
    lastSentG = avg;
    movedSinceSent = false;
    nextFlushAt = 0;
  }
}

void setup() {
  Serial.begin(115200);
  prefs.begin("neraca", false);
  if (!LittleFS.begin(true)) Serial.println("LittleFS gagal dipasang");
  scale.begin(PIN_DOUT, PIN_SCK);
  scale.set_scale(CALIBRATION);
  scale.tare();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  configTime(0, 0, "pool.ntp.org", "time.google.com");           // UTC; tampilan WIB diurus server
  Serial.printf("NERACA %s, stasiun %s, seq terakhir %u\n", FW_VERSION, STATION_ID, prefs.getUInt("seq", 0));
}

unsigned long lastSample = 0;

void loop() {
  if (millis() - lastSample >= 200) {
    lastSample = millis();
    sampleScale();
  }
  flushQueue();
}
