// Локальная модель: мультиномиальный наивный Байес по словам и парам слов.
// Работает целиком на сервере — тексты никуда не отправляются (важно для данных МВД).
// Каждое решение объяснимо: показываем слова, которые сильнее всего повлияли на вывод.

import { tokenize } from './text.js';
import { CATEGORIES } from './synth.js';

const STOP = new Set(['va', 'bor', 'uchun', 'bilan', 'faqat', 'dan', 'ga', 'da', 'na', 'po', 'za', 'ili', 'ot', 'do', 'eto', 'kak', 'vse', 'yoki', 'ham', 'bu', 'shu']);

const K = Number(process.env.MODEL_K || 1.6);

export class Model {
  constructor() {
    this.counts = {};
    this.totals = {};
    this.docs = {};
    this.vocab = new Set();
    this.nDocs = 0;
    for (const c of CATEGORIES) { this.counts[c] = new Map(); this.totals[c] = 0; this.docs[c] = 0; }
  }

  // Дообучение «на лету»: решение аналитика добавляется в модель с весом w.
  // Для наивного Байеса это просто добавление счётчиков — без полного переобучения.
  learn(text, label, w = 3) {
    this.docs[label] += w;
    this.nDocs += w;
    for (const t of new Set(tokenize(text))) {
      this.counts[label].set(t, (this.counts[label].get(t) ?? 0) + w);
      this.totals[label] += w;
      this.vocab.add(t);
    }
  }

  train(samples) {
    for (const { text, label } of samples) {
      this.docs[label]++;
      this.nDocs++;
      for (const t of new Set(tokenize(text))) {
        this.counts[label].set(t, (this.counts[label].get(t) ?? 0) + 1);
        this.totals[label]++;
        this.vocab.add(t);
      }
    }
    return this;
  }

  logLik(c, t) {
    return Math.log(((this.counts[c].get(t) ?? 0) + 1) / (this.totals[c] + this.vocab.size));
  }

  predict(text) {
    const toks = [...new Set(tokenize(text))].filter((t) => this.vocab.has(t));
    const scores = {};
    for (const c of CATEGORIES) {
      let s = Math.log(this.docs[c] / this.nDocs);
      for (const t of toks) s += this.logLik(c, t);
      scores[c] = s;
    }
    // «температура»: наивный Байес слишком самоуверен, смягчаем вероятности до реалистичных
    const T = Math.max(1, toks.length) / K;
    const max = Math.max(...Object.values(scores));
    const exp = Object.fromEntries(CATEGORIES.map((c) => [c, Math.exp((scores[c] - max) / T)]));
    const z = Object.values(exp).reduce((a, b) => a + b, 0);
    const probs = Object.fromEntries(CATEGORIES.map((c) => [c, exp[c] / z]));
    const label = CATEGORIES.reduce((a, b) => (probs[a] >= probs[b] ? a : b));
    // объяснение: вклад слова в выбор метки против «законного» класса
    const vs = label === 'legal' ? CATEGORIES.filter((c) => c !== 'legal').reduce((a, b) => (probs[a] >= probs[b] ? a : b)) : 'legal';
    const evidence = toks
      .filter((t) => !t.includes('+') && !t.startsWith('__') && t.length > 2 && !STOP.has(t))
      .map((t) => ({ token: t, weight: this.logLik(label, t) - this.logLik(vs, t) }))
      .filter((e) => e.weight > 1.8)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6);
    const signals = toks.filter((t) => t.startsWith('__') && !t.includes('+'));
    return { label, confidence: probs[label], probs, evidence, signals };
  }
}

export function evaluate(model, samples) {
  const cm = Object.fromEntries(CATEGORIES.map((a) => [a, Object.fromEntries(CATEGORIES.map((b) => [b, 0]))]));
  let ok = 0;
  for (const s of samples) {
    const p = model.predict(s.text).label;
    cm[s.label][p]++;
    if (p === s.label) ok++;
  }
  const per = {};
  for (const c of CATEGORIES) {
    const tp = cm[c][c];
    const fp = CATEGORIES.reduce((a, o) => a + (o !== c ? cm[o][c] : 0), 0);
    const fn = CATEGORIES.reduce((a, o) => a + (o !== c ? cm[c][o] : 0), 0);
    const precision = tp / (tp + fp || 1);
    const recall = tp / (tp + fn || 1);
    per[c] = { precision, recall, f1: (2 * precision * recall) / (precision + recall || 1), support: tp + fn };
  }
  // главная для нас метрика: незаконное vs законное
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const s of samples) {
    const p = model.predict(s.text).label !== 'legal';
    const y = s.label !== 'legal';
    if (p && y) tp++; else if (p && !y) fp++; else if (!p && y) fn++; else tn++;
  }
  return {
    accuracy: ok / samples.length,
    n: samples.length,
    per,
    confusion: cm,
    binary: { precision: tp / (tp + fp || 1), recall: tp / (tp + fn || 1), falsePositiveRate: fp / (fp + tn || 1), tp, fp, fn, tn },
  };
}
