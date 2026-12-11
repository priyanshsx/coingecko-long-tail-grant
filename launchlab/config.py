#--------------------------------------------------------------#
# config.py
# Every setting the pipeline uses, in one place. Nothing else in
# the project hardcodes a threshold, a venue or a path.
#--------------------------------------------------------------#

# Imports libraries
from pathlib import Path
#--------------------------------------------------------------#

# Paths
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CACHE_DIR = DATA_DIR / "cache"            # raw API responses, git-ignored
REGISTRY_DIR = DATA_DIR / "registry"      # which pools were sampled, per launch hour
OUTPUT_DIR = DATA_DIR / "processed"       # published outputs, committed
RPC_CACHE_DIR = DATA_DIR / "cache" / "rpc"  # finalized RPC answers, git-ignored
REFERENCE_DIR = DATA_DIR / "reference"    # onchain lists built once (DBC configs)
GRADUATES_DIR = REGISTRY_DIR / "graduates"  # onchain graduate lists and samples
#--------------------------------------------------------------#

# Venues: where Solana tokens trade after they leave a launchpad.
# Both were checked in tools/probe_endpoints.py: CoinGecko tracks
# liquidity events for these two, and not for the others we sampled.
NETWORK = "solana"

VENUES = {
    "pumpswap": {
        "display": "PumpSwap",
        "source": "pump.fun graduates",
    },
    "meteora-damm-v2": {
        "display": "Meteora DAMM v2",
        "source": "Meteora launchpad (DBC) graduates",
    },
}
#--------------------------------------------------------------#

# Cohorts: one cohort = one venue x one UTC launch day
COHORT_DAYS = 35          # launch days covered, counting back from yesterday
POOLS_PER_DAY = 24        # pools sampled per venue per launch day
DAY_SLICES = 24           # the day is sampled hour by hour, so the sample
                          # covers every hour, not one busy stretch
#--------------------------------------------------------------#

# Non-graduate group (ADR 0011): pools must be captured while young,
# because the megafilter drops quiet pools within about a week
YOUNG_VENUE = "pumpswap"
YOUNG_CAPTURE_MAX_H = 48          # only pools captured within 48h of creation count
YOUNG_MAX_PAGES_PER_HOUR = 50     # 20 pools a page, so up to 1,000 pools per one-hour window
#--------------------------------------------------------------#

# Measurement
CHECKPOINTS = [1, 7, 15, 30]          # days after launch we report on
HORIZON_DAYS = 30                     # nothing is measured beyond day 30
PULL_WINDOWS_MIN = {"1h": 60, "24h": 1440}

# Activity. Dead pools still see dust trades from bots (fractions of a cent),
# so "any trade" is not a useful sign of life. A pool counts as active on a
# day only if that day's trading volume clears a threshold. The summary also
# reports the other thresholds, so the finding can be checked for sensitivity.
ACTIVE_DAY_VOLUME_USD = 500
ACTIVE_SENSITIVITY_USD = [100, 500, 1000]
MIN_CANDLE_VOLUME_USD = 1       # candles below this are dust, ignored for "last trade"
#--------------------------------------------------------------#

# Inspector thresholds
CREATION_TOLERANCE_H = 1      # candles this long before pool creation are flagged
SPIKE_MULTIPLE = 1000         # one-hour price jump that gets flagged, not removed
#--------------------------------------------------------------#

# Solana programs and accounts (spec 02). Re-checked against the
# pump-fun/pump-public-docs and MeteoraAg repos before use.
WSOL = "So11111111111111111111111111111111111111112"
PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P"
PUMPSWAP_PROGRAM = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA"
PUMP_MIGRATION_ACCOUNT = "39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg"
DBC_PROGRAM = "dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN"
DAMM_V2_PROGRAM = "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG"
DBC_POOL_AUTHORITY = "FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM"
#--------------------------------------------------------------#

# Graduate sample (ADR 0003) and pulls (ADR 0004)
GRADUATES_PER_HOUR = 2
PULL_SHARE = 0.50
PULL_SHARE_SENSITIVITY = [0.25, 0.50, 0.90]
ANY_REMOVAL_MIN_SHARE = 0.01   # "any removal" ignores dust (decided 2026-12-10, spec 03)
# Split pulls (ADR 0012): one wallet's removals within this many minutes,
# reported next to pulls so splitting one into smaller transactions shows
SPLIT_WINDOW_MIN = 60
REPEAT_PULL_MIN_POOLS = 3
FREEZE_UTC = "2026-12-14T00:00:00Z"
#--------------------------------------------------------------#

# API behaviour
CACHE_HOURS = 12          # cached responses younger than this are reused
PAUSE_S = 0.13            # ~460 calls/min ceiling, under the Analyst plan's 500
RPC_MIN_INTERVAL_S = 0.11 # Helius Free: 10 requests a second
#--------------------------------------------------------------#

# Output precision: derived figures are rounded so outputs are
# byte-identical across machines (same rule as Quartermaster)
DECIMALS = 6
#--------------------------------------------------------------#
