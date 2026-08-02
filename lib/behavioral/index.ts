export {
  trackTrade,
  analyzeBehavior,
  calculateBehaviorScore,
  getBehaviorAnalysis,
  getTradeHistory,
  getScoreHistory,
} from "./behavior-tracker";

export type {
  TradeInput,
  TradeRecord,
  HoldingDistribution,
  DetectedPattern,
  BehaviorAnalysis,
  BehaviorScores,
  BehaviorReport,
} from "./behavior-tracker";

export {
  generateCoachingInsights,
  coachOnTrade,
  generateMonthlyBehaviorReport,
  getSimilarTradesOutcome,
} from "./coaching-engine";

export type {
  CoachingInsight,
  TradeCoachingResult,
  MonthlyReport,
  SimilarTradesResult,
} from "./coaching-engine";

export {
  analyzeDiaryEntry,
  extractLessons,
  generateMonthlyLessonReport,
  recallRelevantLessons,
} from "./diary-analysis";

export type {
  DiaryAnalysisResult,
  LessonLearned,
  MonthlyLessonReport,
} from "./diary-analysis";

export {
  checkBeforeTrade,
  suggestRiskGuards,
  setTradeRule,
  getTradeRules,
  toggleTradeRule,
  deleteTradeRule,
} from "./behavior-guards";

export type {
  TradeWarning,
  PreTradeCheck,
  RiskGuardSuggestion,
  TradeRule,
} from "./behavior-guards";
