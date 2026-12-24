/** "28/30" setelah selesai, atau jumlah data yang sudah masuk selama uji berjalan. */
export const testScore = (t: { summary: Record<string, number | string> | null; records: number }) => (t.summary ? `${t.summary.lolos}/${t.summary.total}` : `${t.records} data`);
