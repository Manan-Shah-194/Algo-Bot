export { analyzePerformance, analyzeTickerPerformance } from "./analyzer";
export { evaluateRecommendations } from "./evaluator";
export { getAllRecHistory, getDistinctTickers, getRecHistoryForTicker } from "./history";
export {
  computeCallAccuracy,
  computeCallAccuracyByType,
  classifyOutcome,
  computeCorrelation,
} from "./metrics";
export {
  computeHorizonPerformance,
  computeFactorContributions,
  computeScoreBucketPerformance,
  computeBenchmarkComparison,
  computeRecommendationStatistics,
  generatePerformanceSummary,
} from "./statistics";

// Calibration dashboard
export { generateCalibrationDashboard } from "./calibration";
export type { CalibrationDashboard } from "./calibration";
export { analyzeFactors } from "./factor-analysis";
export type {
  FactorReliability,
  FactorInteraction,
  FactorByHorizon,
  FactorByCallType,
  FalseSignal,
  FactorAnalysisResult,
} from "./factor-analysis";
export { analyzeConfidence } from "./confidence";
export type {
  ConfidenceBucket,
  ConfidenceCalibration,
  DataQualityImpact,
  ConfidenceByContext,
  ConsistencyMetrics,
  ConfidenceAnalysisResult,
} from "./confidence";
export { generateDiagnostics } from "./diagnostics";
export type {
  RegimePerformance,
  CalibrationSuggestion,
  ScoreThresholdAnalysis,
  WorstMiss,
  DiagnosticsSummary,
} from "./diagnostics";

export type {
  PerformanceAnalysis,
  PerformanceOptions,
  EvaluatedRecommendation,
  CallAccuracy,
  HorizonPerformance,
  FactorContribution,
  ScoreBucketPerformance,
  BenchmarkComparison,
  RecommendationStatistics,
  PerformanceSummary,
  RecommendationOutcome,
  CallType,
  RecHistoryRow,
  PricePoint,
} from "./types";
