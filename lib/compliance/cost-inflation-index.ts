const CII: Record<number, number> = {
  2002: 105,
  2003: 109,
  2004: 113,
  2005: 117,
  2006: 122,
  2007: 129,
  2008: 137,
  2009: 148,
  2010: 167,
  2011: 184,
  2012: 200,
  2013: 220,
  2014: 240,
  2015: 254,
  2016: 264,
  2017: 272,
  2018: 280,
  2019: 289,
  2020: 301,
  2021: 317,
  2022: 331,
  2023: 348,
  2024: 363,
  2025: 377,
  2026: 394,
};

export function getCII(fy: number): number | null {
  return CII[fy] ?? null;
}

export function applyCII(
  costBasis: number,
  acquisitionFY: number,
  currentFY: number
): { adjustedCost: number; indexationBenefit: number } {
  const acqCII = getCII(acquisitionFY);
  const curCII = getCII(currentFY);

  if (!acqCII || !curCII || acqCII === 0) {
    return { adjustedCost: costBasis, indexationBenefit: 0 };
  }

  const adjustedCost = Math.round((costBasis * curCII / acqCII) * 100) / 100;
  const benefit = Math.round((adjustedCost - costBasis) * 100) / 100;

  return { adjustedCost, indexationBenefit: benefit };
}

export function getFYFromDate(date: string): number {
  const d = new Date(date);
  const month = d.getMonth();
  const year = d.getFullYear();
  return month >= 3 ? year + 1 : year;
}
