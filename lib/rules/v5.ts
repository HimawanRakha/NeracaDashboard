/** V5 — berat ≤ 0 atau di atas kapasitas stasiun: ditolak di API. */
export function checkV5(weightG: number, capacityG: number): { code: string; message: string } | null {
  if (!Number.isInteger(weightG)) {
    return { code: "WEIGHT_NOT_INTEGER", message: "Berat harus bilangan bulat dalam gram" };
  }
  if (weightG <= 0) {
    return { code: "WEIGHT_OUT_OF_RANGE", message: `Berat ${weightG} g tidak valid: harus lebih dari 0` };
  }
  if (weightG > capacityG) {
    return {
      code: "WEIGHT_OUT_OF_RANGE",
      message: `Berat ${weightG} g melebihi kapasitas stasiun ${capacityG} g`,
    };
  }
  return null;
}
