import type { TestRecord, TestRun } from "@prisma/client";

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function median(values: number[]) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function percentile(values: number[], p: number) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
  return s[idx];
}

/** Precision, recall, F1 per kelas; macro-F1; matriks kebingungan. */
export function classificationMetrics(pairs: { truth: string; pred: string | null }[]) {
  const labels = [...new Set(pairs.flatMap((p) => [p.truth, ...(p.pred ? [p.pred] : [])]))].sort();
  const idx = new Map(labels.map((l, i) => [l, i]));
  const matrix = labels.map(() => labels.map(() => 0));
  for (const p of pairs) {
    if (p.pred && idx.has(p.pred)) matrix[idx.get(p.truth)!][idx.get(p.pred)!]++;
  }
  const classes = labels.map((l, i) => {
    const tp = matrix[i][i];
    const predicted = labels.reduce((s, _l, r) => s + matrix[r][i], 0);
    const actual = pairs.filter((p) => p.truth === l).length;
    const precision = predicted ? tp / predicted : 0;
    const recall = actual ? tp / actual : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    return { label: l, n: actual, precision: round(precision, 3), recall: round(recall, 3), f1: round(f1, 3) };
  });
  const withSupport = classes.filter((c) => c.n > 0);
  const macroF1 = withSupport.length ? round(withSupport.reduce((s, c) => s + c.f1, 0) / withSupport.length, 3) : 0;
  const correct = pairs.filter((p) => p.pred === p.truth).length;
  return { labels, matrix, classes: withSupport, macroF1, accuracy: pairs.length ? round(correct / pairs.length, 3) : 0 };
}

export function computeSummary(run: TestRun, records: TestRecord[]): J {
  const rows = records.map((r) => ({ input: r.input as J, observed: r.observed as J, expected: (r.expected ?? {}) as J, pass: r.pass }));
  switch (run.kind) {
    case "SCALE_ACCURACY": {
      const groups = new Map<number, number[]>();
      for (const r of rows) {
        const ref = Number(r.input.referenceG);
        groups.set(ref, [...(groups.get(ref) ?? []), Number(r.observed.readingG)]);
      }
      const loads = [...groups.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([ref, readings]) => {
          const errs = readings.map((g) => (Math.abs(g - ref) / ref) * 100);
          return {
            referenceG: ref,
            readings,
            n: readings.length,
            meanG: round(readings.reduce((a, b) => a + b, 0) / readings.length, 1),
            meanErrorPct: round(errs.reduce((a, b) => a + b, 0) / errs.length, 3),
            maxErrorPct: round(Math.max(...errs), 3),
          };
        });
      return { loads, overallMaxErrorPct: loads.length ? Math.max(...loads.map((l) => l.maxErrorPct)) : null, records: rows.length };
    }
    case "SCALE_STABILITY": {
      const vals = rows.map((r) => Number(r.observed.readingG));
      const start = vals[0] ?? null;
      const maxChangeG = start === null ? null : Math.max(...vals.map((v) => Math.abs(v - start)));
      return { loadG: (run.config as J).loadG, startG: start, maxChangeG, minutes: rows.length };
    }
    case "OFFLINE_QUEUE": {
      const stored = rows.filter((r) => r.observed.stored).length;
      const lost = rows.filter((r) => !r.observed.stored).length;
      const resent = rows.filter((r) => r.observed.resent).length;
      const duplicateSubmissions = rows.reduce((s, r) => s + Number(r.observed.duplicateSubmissions ?? 0), 0);
      const duplicated = rows.reduce((s, r) => s + Math.max(0, Number(r.observed.storedCopies ?? 1) - 1), 0);
      return { weighings: rows.length, stored, resent, lost, duplicated, duplicateSubmissions };
    }
    case "CHAIN_TRACE": {
      const traced = rows.filter((r) => r.observed.complete).length;
      return { batches: rows.length, traced, tracedPct: rows.length ? round((traced / rows.length) * 100, 1) : 0 };
    }
    case "ANOMALY_DETECTION": {
      const byType = new Map<string, { anomaly: string; rule: string; inserted: number; detected: number; notes: string[] }>();
      let controls = 0;
      let controlsOk = 0;
      for (const r of rows) {
        if (r.input.control) {
          controls++;
          if (r.pass) controlsOk++;
          continue;
        }
        const k = String(r.input.anomaly);
        const cur = byType.get(k) ?? { anomaly: k, rule: String(r.input.rule), inserted: 0, detected: 0, notes: [] };
        cur.inserted++;
        if (r.pass) cur.detected++;
        else cur.notes.push(`harapan ${r.expected.status}, hasil ${r.observed.status}`);
        byType.set(k, cur);
      }
      const types = [...byType.values()];
      return {
        types,
        inserted: types.reduce((s, t) => s + t.inserted, 0),
        detected: types.reduce((s, t) => s + t.detected, 0),
        controls,
        controlsCorrect: controlsOk,
        controlsFlagged: controls - controlsOk,
      };
    }
    case "DOUBLE_CLAIM": {
      const pairs = new Map<string, J[]>();
      for (const r of rows) {
        if (r.input.purposeVariant) continue;
        const k = String(r.input.pair);
        pairs.set(k, [...(pairs.get(k) ?? []), r.observed]);
      }
      const total = pairs.size;
      const rejected = [...pairs.values()].filter((p) => p.filter((o) => o.httpCode === 201).length === 1 && p.some((o) => o.httpCode === 409)).length;
      const variants = rows.filter((r) => r.input.purposeVariant);
      return {
        pairs: total,
        doubleRejected: rejected,
        ratio: `${rejected}/${total}`,
        otherPurposeAccepted: variants.filter((r) => r.observed.httpCode === 201).length,
        otherPurposeTried: variants.length,
      };
    }
    case "CV_EVAL": {
      const pairs = rows.map((r) => ({ truth: String(r.input.label), pred: (r.observed.predicted as string) ?? null }));
      const m = classificationMetrics(pairs);
      const latencies = rows.map((r) => Number(r.observed.latencyMs)).filter((n) => Number.isFinite(n) && n > 0);
      return {
        images: rows.length,
        modelVersion: run.modelVersion ?? rows.find((r) => r.observed.modelVersion)?.observed.modelVersion ?? null,
        modelMissing: rows.length > 0 && rows.every((r) => !r.observed.predicted),
        noSuggestion: rows.filter((r) => r.observed.predicted && !r.observed.suggest).length,
        medianLatencyMs: median(latencies),
        ...m,
      };
    }
    case "MATCHING": {
      const withRec = rows.filter((r) => (r.observed.recommendations as J[] | undefined)?.length).length;
      const combined = rows.filter((r) => (r.observed.recommendations as J[] | undefined)?.some((x) => (x.combinedLots as J[]).length > 1)).length;
      return { lots: rows.length, withRecommendation: withRec, combinedExamples: combined };
    }
    case "RECORDING_TIME": {
      const d = rows.map((r) => Number(r.observed.durationSec));
      return {
        transactions: d.length,
        medianSec: median(d),
        p90Sec: percentile(d, 90),
        within60: d.filter((x) => x <= 60).length,
        within60Pct: d.length ? round((d.filter((x) => x <= 60).length / d.length) * 100, 1) : 0,
      };
    }
    case "INTEGRATION": {
      const complete = rows.filter((r) => r.pass).length;
      return { transactions: rows.length, complete, ratio: `${complete}/${rows.length}` };
    }
  }
  return {};
}
