import type { PerformanceAnalysis, PerformanceOptions } from "./types";
import { analyzePerformance } from "./analyzer";
import { analyzeFactors, type FactorAnalysisResult } from "./factor-analysis";
import { analyzeConfidence, type ConfidenceAnalysisResult } from "./confidence";
import { generateDiagnostics, type DiagnosticsSummary } from "./diagnostics";

export interface CalibrationDashboard {
  performance: PerformanceAnalysis;
  factor_analysis: FactorAnalysisResult;
  confidence_analysis: ConfidenceAnalysisResult;
  diagnostics: DiagnosticsSummary;
  generated_at: string;
}

export async function generateCalibrationDashboard(
  options: PerformanceOptions = {}
): Promise<CalibrationDashboard> {
  const performance = await analyzePerformance(options);
  const evaluated = performance.evaluated_recommendations;

  const factorAnalysis = analyzeFactors(evaluated);
  const confidenceAnalysis = analyzeConfidence(evaluated);

  const diagnostics = generateDiagnostics(
    evaluated,
    factorAnalysis.reliability,
    confidenceAnalysis.confidence_predictive,
    confidenceAnalysis.overall_calibration_error
  );

  return {
    performance,
    factor_analysis: factorAnalysis,
    confidence_analysis: confidenceAnalysis,
    diagnostics,
    generated_at: new Date().toISOString(),
  };
}
