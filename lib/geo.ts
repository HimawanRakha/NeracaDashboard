/** Jarak dan wilayah. Bebas dari server. */
export type Point = { lat: number; lng: number };

export function haversineKm(a: Point, b: Point): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Perkiraan jarak jalan: garis lurus dikali faktor belok kota. */
export const roadKm = (a: Point, b: Point, factor = 1.3) => haversineKm(a, b) * factor;

export const REGION = "Kota Surabaya";
export const CITY_CENTER: Point = { lat: -7.2756, lng: 112.7378 };

/** Titik tengah kecamatan (perkiraan) untuk mengisi lokasi awal saat mendaftar. */
export const DISTRICTS: { name: string; lat: number; lng: number }[] = [
  { name: "Asemrowo", lat: -7.2452, lng: 112.7008 }, { name: "Benowo", lat: -7.2355, lng: 112.6457 }, { name: "Bubutan", lat: -7.2489, lng: 112.7287 },
  { name: "Bulak", lat: -7.2331, lng: 112.7906 }, { name: "Dukuh Pakis", lat: -7.2905, lng: 112.6996 }, { name: "Gayungan", lat: -7.3346, lng: 112.7262 },
  { name: "Genteng", lat: -7.2591, lng: 112.7457 }, { name: "Gubeng", lat: -7.2803, lng: 112.7541 }, { name: "Gunung Anyar", lat: -7.3389, lng: 112.7891 },
  { name: "Jambangan", lat: -7.3203, lng: 112.7143 }, { name: "Karang Pilang", lat: -7.3331, lng: 112.6944 }, { name: "Kenjeran", lat: -7.2214, lng: 112.7702 },
  { name: "Krembangan", lat: -7.2333, lng: 112.7252 }, { name: "Lakarsantri", lat: -7.3105, lng: 112.6466 }, { name: "Mulyorejo", lat: -7.2669, lng: 112.7862 },
  { name: "Pabean Cantian", lat: -7.2206, lng: 112.7338 }, { name: "Pakal", lat: -7.2386, lng: 112.6234 }, { name: "Rungkut", lat: -7.3219, lng: 112.7745 },
  { name: "Sambikerep", lat: -7.2741, lng: 112.6524 }, { name: "Sawahan", lat: -7.2727, lng: 112.7214 }, { name: "Semampir", lat: -7.2189, lng: 112.7489 },
  { name: "Simokerto", lat: -7.2395, lng: 112.7539 }, { name: "Sukolilo", lat: -7.2905, lng: 112.7983 }, { name: "Sukomanunggal", lat: -7.2688, lng: 112.6972 },
  { name: "Tambaksari", lat: -7.2532, lng: 112.7655 }, { name: "Tandes", lat: -7.2587, lng: 112.6765 }, { name: "Tegalsari", lat: -7.2733, lng: 112.7375 },
  { name: "Tenggilis Mejoyo", lat: -7.3197, lng: 112.7583 }, { name: "Wiyung", lat: -7.3127, lng: 112.6892 }, { name: "Wonocolo", lat: -7.3222, lng: 112.7388 },
  { name: "Wonokromo", lat: -7.2991, lng: 112.7372 },
];
export const district = (name: string | null | undefined) => DISTRICTS.find((d) => d.name === name) ?? null;
