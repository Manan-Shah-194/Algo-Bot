import { batch } from "./db";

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
    ]).then(() => undefined);
    ensured.catch(() => { ensured = null; });
  }
  return ensured;
}
