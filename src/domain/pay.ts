// Pay sources: gross and Take-home per check and per month, estimated taxes, and the counselor's Bucket ratios.
import { uid, type Deduction, type Freq, type Income } from "./data";

const CHECKS_PER_YEAR: Record<Freq, number> = { weekly: 52, "every 2 weeks": 26, "twice a month": 24, monthly: 12 };

export const checksPerMonth = (freq: Freq) => CHECKS_PER_YEAR[freq] / 12;

export function grossPerCheck(i: Income) {
  return i.hourly ? (i.rate * i.hours * 52) / CHECKS_PER_YEAR[i.freq] : i.gross;
}

export function incomeMath(i: Income) {
  const gross = grossPerCheck(i);
  const deductions = i.deductions.reduce((a, d) => a + d.amount, 0);
  const perMonth = CHECKS_PER_YEAR[i.freq] / 12;
  return { gross, deductions, net: gross - deductions, monthlyGross: gross * perMonth, monthlyNet: (gross - deductions) * perMonth };
}

export function payMath(incomes: Income[]) {
  const all = incomes.map(incomeMath);
  const gross = all.reduce((a, x) => a + x.monthlyGross, 0);
  const net = all.reduce((a, x) => a + x.monthlyNet, 0);
  return { gross, deductions: gross - net, net };
}

// 2026 tax-year figures, single filer: IRS Rev. Proc. 2025-32 and the state's revenue department.
const FED_STD = 16100;
const FED_BRACKETS: [number, number][] = [[12400, 0.1], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]];
const STATE_STD = 15300;
const STATE_BRACKETS: [number, number][] = [[33310, 0.0535], [109430, 0.068], [203150, 0.0785], [Infinity, 0.0985]];

function bracketTax(taxable: number, brackets: [number, number][]) {
  let tax = 0, prev = 0;
  for (const [top, rate] of brackets) {
    if (taxable <= prev) break;
    tax += (Math.min(taxable, top) - prev) * rate;
    prev = top;
  }
  return tax;
}

export const TAX_NAMES = ["Federal tax", "Social Security", "Medicare", "State tax"];
/** A deduction estimateTaxes made, including state tax lines saved under an older name ("XX state tax"). */
export const isTaxLine = (name: string) => TAX_NAMES.includes(name) || name.endsWith(" state tax");

// Estimated withholding per paycheck, treating this income as your only one (like a default W-4).
// The state doesn't tax Guard pay (military pay subtraction), so Guard gets no state tax.
export function estimateTaxes(i: Income): Deduction[] {
  const n = CHECKS_PER_YEAR[i.freq];
  const gross = grossPerCheck(i);
  const annual = gross * n;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const out = [
    { name: "Federal tax", amount: r2(bracketTax(Math.max(0, annual - FED_STD), FED_BRACKETS) / n) },
    { name: "Social Security", amount: r2(gross * 0.062) },
    { name: "Medicare", amount: r2(gross * 0.0145) },
  ];
  if (i.kind !== "guard") out.push({ name: "State tax", amount: r2(bracketTax(Math.max(0, annual - STATE_STD), STATE_BRACKETS) / n) });
  return out.map((d) => ({ id: uid(), ...d }));
}
