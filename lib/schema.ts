import { all, batch, one, run } from "./db";

const USER_TABLES = [
  "holdings", "portfolio_snapshots", "alerts", "alert_rules", "transactions",
  "thesis", "research_notes", "knowledge_docs", "saved_strategies",
  "copilot_conversations", "journal_entries", "watchlist_folders",
  "watchlist_metadata", "ipo_watchlist", "ai_conversations", "diary_analysis",
  "lessons_learned", "user_trade_rules", "behavior_trades", "behavior_scores",
  "fin_watchlist", "unified_alert_rules", "unified_alert_events", "research_items",
];

async function migrateUserIds() {
  for (const table of USER_TABLES) {
    try {
      await run(`ALTER TABLE ${table} ADD COLUMN user_id TEXT NOT NULL DEFAULT ''`);
    } catch {
      // column already exists
    }
  }
}

async function assignOrphanedData() {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) return;
  for (const table of USER_TABLES) {
    try {
      await run(`UPDATE ${table} SET user_id = ? WHERE user_id = ''`, [adminEmail]);
    } catch {
      // table may not exist yet
    }
  }
}

async function migrateNextDayPredictionsCheck() {
  try {
    const row = await one<{ sql: string }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'next_day_predictions'"
    );
    if (!row?.sql || row.sql.includes("partial_hit")) return;

    await batch([
      {
        sql: `CREATE TABLE next_day_predictions_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          target_date TEXT NOT NULL,
          data_from_date TEXT NOT NULL,
          symbol TEXT NOT NULL,
          direction TEXT NOT NULL CHECK(direction IN ('bullish', 'bearish')),
          conviction TEXT NOT NULL DEFAULT 'medium',
          entry_price REAL NOT NULL,
          stop_loss_pct REAL NOT NULL,
          target_pct REAL NOT NULL,
          expected_mid_pct REAL NOT NULL DEFAULT 0,
          confidence REAL NOT NULL DEFAULT 0,
          model_source TEXT NOT NULL DEFAULT 'deterministic',
          factors_json TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'partial_hit', 'target_hit', 'sl_hit', 'win', 'loss', 'flat', 'ungraded')),
          actual_open REAL,
          actual_high REAL,
          actual_low REAL,
          actual_close REAL,
          actual_return_pct REAL,
          graded_at TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(target_date, symbol, direction)
        )`,
      },
      {
        sql: `INSERT INTO next_day_predictions_v2 (
          id, target_date, data_from_date, symbol, direction, conviction,
          entry_price, stop_loss_pct, target_pct, expected_mid_pct, confidence,
          model_source, factors_json, status, actual_open, actual_high,
          actual_low, actual_close, actual_return_pct, graded_at, created_at
        ) SELECT
          id, target_date, data_from_date, symbol, direction, conviction,
          entry_price, stop_loss_pct, target_pct, expected_mid_pct, confidence,
          model_source, factors_json, status, actual_open, actual_high,
          actual_low, actual_close, actual_return_pct, graded_at, created_at
        FROM next_day_predictions`,
      },
      { sql: "DROP TABLE next_day_predictions" },
      { sql: "ALTER TABLE next_day_predictions_v2 RENAME TO next_day_predictions" },
    ]);
  } catch {
    // non-fatal if table doesn't exist yet or already migrated
  }
}

let ensured: Promise<void> | null = null;

export function ensureTables(): Promise<void> {
  if (!ensured) {
    ensured = batch([
      {
        sql: `CREATE TABLE IF NOT EXISTS portfolio_snapshots (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT UNIQUE NOT NULL,
          invested REAL NOT NULL,
          current REAL NOT NULL,
          pnl REAL NOT NULL,
          nifty REAL,
          breakdown TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS signal_state (
          ticker TEXT PRIMARY KEY,
          call TEXT NOT NULL,
          combined_score REAL NOT NULL,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS alerts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          kind TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          read INTEGER DEFAULT 0
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          exchange TEXT NOT NULL DEFAULT 'NSE',
          type TEXT NOT NULL CHECK(type IN ('BUY','SELL','DIVIDEND')),
          quantity REAL NOT NULL,
          price REAL NOT NULL,
          fees REAL NOT NULL DEFAULT 0,
          date TEXT NOT NULL,
          notes TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS rec_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          horizon TEXT NOT NULL DEFAULT 'medium',
          call TEXT NOT NULL,
          combined_score REAL NOT NULL,
          technical_score REAL,
          fundamental_score REAL,
          valuation_score REAL,
          sentiment_score REAL,
          risk_score REAL,
          confidence REAL,
          data_quality REAL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS thesis (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT UNIQUE NOT NULL,
          thesis TEXT NOT NULL DEFAULT '',
          target_price REAL,
          invalidation_price REAL,
          holding_period TEXT,
          expected_cagr REAL,
          risk_level TEXT,
          review_date TEXT,
          notes TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS alert_rules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          rule_type TEXT NOT NULL,
          threshold REAL NOT NULL DEFAULT 0,
          enabled INTEGER NOT NULL DEFAULT 1,
          last_triggered_at TEXT,
          cooldown_minutes INTEGER NOT NULL DEFAULT 60,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS research_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          content TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'general',
          tags TEXT NOT NULL DEFAULT '[]',
          linked_tickers TEXT NOT NULL DEFAULT '[]',
          favorite INTEGER NOT NULL DEFAULT 0,
          archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS knowledge_docs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          filename TEXT NOT NULL,
          doc_type TEXT NOT NULL DEFAULT 'other',
          content TEXT NOT NULL DEFAULT '',
          chunks TEXT NOT NULL DEFAULT '[]',
          linked_tickers TEXT NOT NULL DEFAULT '[]',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS saved_strategies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          rules TEXT NOT NULL DEFAULT '[]',
          last_run_at TEXT,
          last_result_count INTEGER,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS copilot_conversations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL DEFAULT 'New Conversation',
          messages TEXT NOT NULL DEFAULT '[]',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS journal_entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          content TEXT NOT NULL DEFAULT '',
          entry_type TEXT NOT NULL DEFAULT 'general',
          mood TEXT DEFAULT NULL,
          confidence_before INTEGER DEFAULT NULL,
          confidence_after INTEGER DEFAULT NULL,
          expected_return REAL DEFAULT NULL,
          actual_return REAL DEFAULT NULL,
          linked_tickers TEXT NOT NULL DEFAULT '[]',
          linked_portfolios TEXT NOT NULL DEFAULT '[]',
          tags TEXT NOT NULL DEFAULT '[]',
          category TEXT NOT NULL DEFAULT 'general',
          lessons TEXT NOT NULL DEFAULT '[]',
          mistakes TEXT NOT NULL DEFAULT '[]',
          favorite INTEGER NOT NULL DEFAULT 0,
          archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS watchlist_folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          color TEXT DEFAULT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS watchlist_metadata (
          symbol TEXT PRIMARY KEY,
          folder_id INTEGER DEFAULT NULL,
          tags TEXT NOT NULL DEFAULT '[]',
          notes TEXT NOT NULL DEFAULT '',
          priority INTEGER NOT NULL DEFAULT 0,
          added_reason TEXT NOT NULL DEFAULT '',
          target_price REAL DEFAULT NULL,
          alert_enabled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS ipo_watchlist (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          company_name TEXT NOT NULL,
          symbol TEXT DEFAULT NULL,
          issue_size REAL DEFAULT NULL,
          price_band_low REAL DEFAULT NULL,
          price_band_high REAL DEFAULT NULL,
          open_date TEXT DEFAULT NULL,
          close_date TEXT DEFAULT NULL,
          listing_date TEXT DEFAULT NULL,
          status TEXT NOT NULL DEFAULT 'upcoming',
          gmp REAL DEFAULT NULL,
          subscription_retail REAL DEFAULT NULL,
          subscription_hni REAL DEFAULT NULL,
          subscription_qib REAL DEFAULT NULL,
          listing_price REAL DEFAULT NULL,
          current_price REAL DEFAULT NULL,
          notes TEXT NOT NULL DEFAULT '',
          ai_summary TEXT NOT NULL DEFAULT '',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS agent_results (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          agent_type TEXT NOT NULL,
          result TEXT NOT NULL DEFAULT '{}',
          confidence REAL NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS ai_conversations (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL DEFAULT 'New Conversation',
          messages TEXT NOT NULL DEFAULT '[]',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS diary_analysis (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entry_id INTEGER NOT NULL,
          sentiment TEXT NOT NULL DEFAULT 'neutral',
          emotions TEXT NOT NULL DEFAULT '[]',
          conviction_level INTEGER NOT NULL DEFAULT 5,
          extracted_thesis TEXT NOT NULL DEFAULT '',
          analysis_date TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(entry_id)
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS lessons_learned (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          lesson_text TEXT NOT NULL,
          related_ticker TEXT,
          related_action TEXT,
          cost_amount REAL DEFAULT 0,
          cost_pct REAL DEFAULT 0,
          improvement_needed TEXT NOT NULL DEFAULT '',
          source_entry_id INTEGER,
          source_trade_id INTEGER,
          lesson_date TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS user_trade_rules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          rule_type TEXT NOT NULL,
          rule_text TEXT NOT NULL,
          rule_value REAL,
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS peer_stats (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_hash TEXT NOT NULL UNIQUE,
          portfolio_value REAL NOT NULL DEFAULT 0,
          total_return_pct REAL NOT NULL DEFAULT 0,
          sharpe_ratio REAL NOT NULL DEFAULT 0,
          win_rate REAL NOT NULL DEFAULT 0,
          opt_in_leaderboard INTEGER NOT NULL DEFAULT 0,
          last_updated TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS behavior_trades (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          entry_price REAL NOT NULL,
          exit_price REAL NOT NULL,
          entry_date TEXT NOT NULL,
          exit_date TEXT NOT NULL,
          quantity REAL NOT NULL DEFAULT 1,
          reason TEXT NOT NULL DEFAULT '',
          pnl REAL NOT NULL,
          return_pct REAL NOT NULL,
          holding_days INTEGER NOT NULL,
          outcome TEXT NOT NULL CHECK(outcome IN ('win', 'loss', 'breakeven')),
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS behavior_scores (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL UNIQUE,
          total_trades INTEGER NOT NULL,
          win_rate REAL NOT NULL,
          discipline_score REAL NOT NULL,
          fomo_score REAL NOT NULL,
          patience_score REAL NOT NULL,
          loss_aversion_score REAL NOT NULL,
          overall_score REAL NOT NULL,
          patterns TEXT NOT NULL DEFAULT '[]',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS forecast_cones (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          date TEXT NOT NULL,
          high_68 REAL NOT NULL,
          low_68 REAL NOT NULL,
          high_95 REAL NOT NULL,
          low_95 REAL NOT NULL,
          mean_price REAL NOT NULL,
          volatility REAL NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(ticker, date)
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS signal_accuracy (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          recommendation_type TEXT NOT NULL,
          accuracy_pct REAL NOT NULL,
          total_tested INTEGER NOT NULL,
          hits INTEGER NOT NULL DEFAULT 0,
          misses INTEGER NOT NULL DEFAULT 0,
          last_updated TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(recommendation_type)
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS detected_patterns (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          pattern_type TEXT NOT NULL,
          confidence REAL NOT NULL DEFAULT 0,
          target_price REAL,
          stop_loss REAL,
          breakout_price REAL,
          formed_date TEXT NOT NULL,
          days_to_formation INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'formed' CHECK(status IN ('forming','formed','broken','target_hit')),
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS elliott_waves (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticker TEXT NOT NULL,
          wave_structure TEXT NOT NULL DEFAULT '12345',
          current_wave TEXT NOT NULL DEFAULT '1',
          targets TEXT NOT NULL DEFAULT '[]',
          retracement_levels TEXT NOT NULL DEFAULT '[]',
          detected_date TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(ticker)
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS pattern_backtest_results (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          pattern_type TEXT NOT NULL UNIQUE,
          success_rate REAL NOT NULL DEFAULT 0,
          avg_move_pct REAL NOT NULL DEFAULT 0,
          avg_days_to_target REAL NOT NULL DEFAULT 0,
          sample_size INTEGER NOT NULL DEFAULT 0,
          rr_ratio REAL NOT NULL DEFAULT 0,
          bull_accuracy REAL NOT NULL DEFAULT 0,
          bear_accuracy REAL NOT NULL DEFAULT 0,
          last_updated TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS next_day_predictions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          target_date TEXT NOT NULL,
          data_from_date TEXT NOT NULL,
          symbol TEXT NOT NULL,
          direction TEXT NOT NULL CHECK(direction IN ('bullish', 'bearish')),
          conviction TEXT NOT NULL DEFAULT 'medium',
          entry_price REAL NOT NULL,
          stop_loss_pct REAL NOT NULL,
          target_pct REAL NOT NULL,
          expected_mid_pct REAL NOT NULL DEFAULT 0,
          confidence REAL NOT NULL DEFAULT 0,
          model_source TEXT NOT NULL DEFAULT 'deterministic',
          factors_json TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'partial_hit', 'target_hit', 'sl_hit', 'win', 'loss', 'flat', 'ungraded')),
          actual_open REAL,
          actual_high REAL,
          actual_low REAL,
          actual_close REAL,
          actual_return_pct REAL,
          graded_at TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(target_date, symbol, direction)
        )`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS next_day_reports (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          target_date TEXT NOT NULL,
          scope TEXT NOT NULL DEFAULT 'liquid',
          data_from_date TEXT NOT NULL,
          report_json TEXT NOT NULL,
          locked INTEGER NOT NULL DEFAULT 1,
          locked_at TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(target_date, scope)
        )`,
      },
    ])
      .then(() => migrateUserIds())
      .then(() => assignOrphanedData())
      .then(() => migrateNextDayPredictionsCheck())
      .then(() => undefined);
    ensured.catch(() => { ensured = null; });
  }
  return ensured;
}
