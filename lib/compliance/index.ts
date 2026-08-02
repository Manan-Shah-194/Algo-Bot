export { computeCapitalGains } from "./capital-gains";
export type { GainEntry, CapitalGainsReport } from "./capital-gains";

export { applyCII, getCII, getFYFromDate } from "./cost-inflation-index";

export { generateSchedule112A } from "./itr-annexure";

export { generateDividendReport } from "./dividend-report";
export type { DividendEntry, DividendReport } from "./dividend-report";

export { identifyLosses, checkWashSale } from "./tax-harvesting";
export type { HarvestOpportunity, TaxHarvestingResult } from "./tax-harvesting";
