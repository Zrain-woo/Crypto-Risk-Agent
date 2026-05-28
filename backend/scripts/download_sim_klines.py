from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_ROOT.parent
sys.path.insert(0, str(BACKEND_ROOT))

from app.services.sim_engine import (  # noqa: E402
    INTERVAL_MINUTES,
    KLINE_COUNT,
    KLINE_DIR,
    LOOKBACK_DAYS,
    SYMBOLS,
    _build_mock_klines,
)


BINANCE_KLINES_URL = "https://api.binance.com/api/v3/klines"


def _normalize_binance_kline(row: list[object]) -> dict[str, float | int]:
    return {
        "openTime": int(row[0]),
        "open": float(row[1]),
        "high": float(row[2]),
        "low": float(row[3]),
        "close": float(row[4]),
        "volume": float(row[5]),
        "closeTime": int(row[6]),
    }


def _fetch_klines(symbol: str, timeout: int) -> list[dict[str, float | int]]:
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=LOOKBACK_DAYS)
    params = {
        "symbol": symbol,
        "interval": f"{INTERVAL_MINUTES}m",
        "startTime": int(start.timestamp() * 1000),
        "endTime": int(end.timestamp() * 1000),
        "limit": 1000,
    }
    response = requests.get(BINANCE_KLINES_URL, params=params, timeout=timeout)
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, list) or not data:
        raise RuntimeError("empty response")
    return [_normalize_binance_kline(row) for row in data[:KLINE_COUNT]]


def download_symbol(symbol: str, timeout: int) -> dict[str, object]:
    try:
        klines = _fetch_klines(symbol, timeout)
        source = "binance"
        error = ""
    except Exception as exc:
        klines = _build_mock_klines(symbol)
        source = "mock"
        error = str(exc)

    KLINE_DIR.mkdir(parents=True, exist_ok=True)
    output_path = KLINE_DIR / f"{symbol}.json"
    with output_path.open("w", encoding="utf-8") as file:
        json.dump(klines, file, ensure_ascii=False, indent=2)

    return {
        "symbol": symbol,
        "source": source,
        "count": len(klines),
        "path": str(output_path.relative_to(REPO_ROOT)),
        "error": error,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Download 7d 15m Binance klines for the simulator.")
    parser.add_argument("--timeout", type=int, default=10)
    args = parser.parse_args()

    results = [download_symbol(symbol, args.timeout) for symbol in SYMBOLS]
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
