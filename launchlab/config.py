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
OUTPUT_DIR = DATA_DIR / "processed"       # published outputs, committed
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
        "source": "Meteora launchpad graduates and direct launches",
    },
}
#--------------------------------------------------------------#

# Cohorts: one cohort = one venue x one UTC launch day
COHORT_DAYS = 35          # launch days covered, counting back from yesterday
POOLS_PER_DAY = 20        # pools sampled per venue per launch day
DAY_SLICES = 4            # the day is sampled in 4 six-hour slices, so the
                          # sample isn't bunched at one time of day
#--------------------------------------------------------------#

# Measurement
CHECKPOINTS = [1, 7, 15, 30]          # days after launch we report on
HORIZON_DAYS = 30                     # nothing is measured beyond day 30
PULL_WINDOWS_MIN = {"1h": 60, "24h": 1440}
#--------------------------------------------------------------#

# Inspector thresholds
CREATION_TOLERANCE_H = 1      # candles this long before pool creation are flagged
SPIKE_MULTIPLE = 1000         # one-hour price jump that gets flagged, not removed
#--------------------------------------------------------------#

# API behaviour
CACHE_HOURS = 12          # cached responses younger than this are reused
PAUSE_S = 0.13            # ~460 calls/min ceiling, under the Analyst plan's 500
#--------------------------------------------------------------#

# Output precision: derived figures are rounded so outputs are
# byte-identical across machines (same rule as Quartermaster)
DECIMALS = 6
#--------------------------------------------------------------#
