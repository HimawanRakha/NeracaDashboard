import { vi } from "vitest";

// Sesi masuk tidak diuji di sini; fungsi yang diuji menerima penggunanya sebagai argumen.
vi.mock("@/auth", () => ({ auth: async () => null }));
