import type { CapitalGainsReport, GainEntry } from "./capital-gains";
import { applyCII, getFYFromDate } from "./cost-inflation-index";

function escapeCSV(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatDate(d: string): string {
  const parts = d.split("-");
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return d;
}

export function generateSchedule112A(
  fy: number,
  report: CapitalGainsReport
): string {
  const headers = [
    "S.No",
    "Nature of Asset",
    "Ticker",
    "Date of Acquisition",
    "Date of Sale",
    "Full Value of Consideration",
    "Cost of Acquisition",
    "CII Adjusted Cost",
    "Expense of Transfer",
    "Income/Loss",
    "Holding Period (Days)",
    "Classification",
  ];

  const rows: string[][] = [];
  let sno = 0;

  rows.push(["", "--- LONG TERM CAPITAL GAINS (Section 112A) ---", "", "", "", "", "", "", "", "", "", ""]);

  for (const e of report.ltcg) {
    sno++;
    const acqFY = getFYFromDate(e.buyDate);
    const { adjustedCost } = applyCII(e.costBasis, acqFY, fy);
    const adjustedGain = Math.round((e.saleValue - adjustedCost) * 100) / 100;

    rows.push([
      String(sno),
      "Listed Equity Shares",
      e.ticker,
      formatDate(e.buyDate),
      formatDate(e.sellDate),
      String(e.saleValue),
      String(e.costBasis),
      String(adjustedCost),
      String(e.fees),
      String(adjustedGain),
      String(e.holdingDays),
      "LTCG",
    ]);
  }

  if (report.ltcg.length > 0) {
    const totalAdjustedLTCG = report.ltcg.reduce((s, e) => {
      const acqFY = getFYFromDate(e.buyDate);
      const { adjustedCost } = applyCII(e.costBasis, acqFY, fy);
      return s + (e.saleValue - adjustedCost);
    }, 0);
    rows.push(["", "", "", "", "Total LTCG", "", "", "", "", String(Math.round(totalAdjustedLTCG * 100) / 100), "", ""]);
  }

  rows.push(["", "", "", "", "", "", "", "", "", "", "", ""]);
  rows.push(["", "--- SHORT TERM CAPITAL GAINS (Section 111A) ---", "", "", "", "", "", "", "", "", "", ""]);

  for (const e of report.stcg) {
    sno++;
    rows.push([
      String(sno),
      "Listed Equity Shares",
      e.ticker,
      formatDate(e.buyDate),
      formatDate(e.sellDate),
      String(e.saleValue),
      String(e.costBasis),
      "N/A",
      String(e.fees),
      String(e.gain),
      String(e.holdingDays),
      "STCG",
    ]);
  }

  if (report.stcg.length > 0) {
    rows.push(["", "", "", "", "Total STCG", "", "", "", "", String(report.totalSTCG), "", ""]);
  }

  rows.push(["", "", "", "", "", "", "", "", "", "", "", ""]);
  rows.push(["", "", "", "", "Net Capital Gain", "", "", "", "", String(report.netGain), "", ""]);

  const csv = [
    headers.map(escapeCSV).join(","),
    ...rows.map((r) => r.map(escapeCSV).join(",")),
  ].join("\n");

  return csv;
}
