// Opportunity Classification Engine — classifies stocks into investment
// categories based on their scoring profile.
//
// The engine is registry-based: it runs every rule from opportunity-rules.ts
// and collects all matches. A stock can belong to multiple categories.
// New categories are added by defining a new rule — this file doesn't change.
//
// Classifications complement (not replace) the recommendation engine.
// The Recommendation Score remains the primary investment decision signal.
// Categories explain the investment *style* or *thesis* behind an opportunity.

import type { ScoringResult } from "./scoring";
import type { OpportunityCategoryResult } from "./opportunity-types";
import { RULES } from "./opportunity-rules";

export function classifyOpportunity(r: ScoringResult): OpportunityCategoryResult[] {
  const categories: OpportunityCategoryResult[] = [];

  for (const rule of RULES) {
    const result = rule.evaluate(r);
    if (result) {
      categories.push(result);
    }
  }

  categories.sort((a, b) => b.confidence - a.confidence);

  return categories;
}
