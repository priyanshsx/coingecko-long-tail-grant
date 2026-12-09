# 02. Graduate verification

Facts below come from the program docs, IDLs and source code, checked on 2026-12-09. Sources are listed at the end. Addresses are copied from those sources. **Re-check each against its source before using it in code.**

## pump.fun → PumpSwap

| Item | Value |
|---|---|
| pump.fun program | `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P` |
| PumpSwap program | `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA` |
| Migration instructions | `migrate` (SOL quote), `migrate_v2` (custom quote) |
| Fixed account in every migration (`withdraw_authority`) | `39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg` |

**Address check for pool P with base mint M:**
1. `pool_authority = PDA(["pool-authority", M], pump.fun program)`
2. `expected = PDA(["pool", u16_le(0), pool_authority, M, wSOL], PumpSwap program)`
3. P is a SOL-paired graduate if and only if `P == expected`.

This needs no RPC call. The lookup can also run it **forwards**: given only a mint, compute the expected pool and ask CoinGecko for it.

**Why it should hold:**
- PumpSwap's `create_pool` requires `creator` to sign.
- Only the pump.fun program can sign for its own `pool-authority` PDA.
- So no one else can create a pool at that address.

This is an inference from the IDL's signer flag. It is not documented, so the confirmation below is required.

**Not covered:** `migrate_v2` pools quoted in something other than wSOL.

**Transaction filter for the list (spec 01):** a migrate call succeeds even when it does nothing, logging "Bonding curve already migrated". Count a transaction only if it contains PumpSwap `CreatePool` or `CompletePumpAmmMigrationEvent`. The fee payer is arbitrary, because anyone can call migrate, so never use the signer as the test.

## Meteora DBC → DAMM v2

| Item | Value |
|---|---|
| DBC program | `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN` |
| DAMM v2 program | `cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG` |
| DBC pool authority | `FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM` |
| Migration instruction | `migration_damm_v2` |

**Do not trust `pool.creator` alone.** In DAMM v2 it is an unchecked account that anyone can set.

**Address check for pool P with mints A, B:** for each DAMM v2 config C whose `pool_creator_authority == FhVo3…`, compute `PDA(["pool", C, max(A,B), min(A,B)], DAMM v2 program)`. P is a DBC graduate if one of them equals P.

**The config list** is built once onchain: `getProgramAccounts` on the DAMM v2 program, filtered on `pool_creator_authority` at byte offset 40. It is saved to `data/reference/dbc_configs.json`. The docs list 7 configs; only 3 were confirmed onchain, and others may exist.

**Quote:** SOL-quoted pools only (decided 2026-12-09). This keeps pull shares comparable across both venues. DBC graduates quoted in anything else, such as USDC, are not covered. The pipeline reports how many were left out each day.

**LP:** unlike pump.fun, migrated LP is not burned. At least 10% must stay locked at day 1 (Meteora docs). This is context for how to read pulls on this venue.

## Confirmation before use (required)

1. Take ~20 pools from parsed migration transactions, and check the address rule gives `true` for all of them.
2. Take ~20 non-graduate PumpSwap pools from the registry, and check it gives `false` for all of them.
3. Do the same for Meteora with the configs found.
4. Commit these pools as test fixtures (spec 09).

Any mismatch stops the build, and the rule gets revisited.

## Unverified

- The signer-based inference above (needs the confirmation).
- DBC configs beyond the 7 documented.
- Whether `getProgramAccounts` with that filter works on Helius Free (5 req/s limit for that method).

## Sources

- github.com/pump-fun/pump-public-docs: `PUMP_PROGRAM_README.md`, `PUMP_SWAP_README.md`, `idl/`, `instructions/CREATE_WITH_PUMP_COIN_QUOTE.md`
- github.com/MeteoraAg/dynamic-bonding-curve (README, `migrate_damm_v2_initialize_pool.rs`)
- github.com/MeteoraAg/damm-v2 (`ix_initialize_pool.rs`, `ix_initialize_pool_with_dynamic_config.rs`)
- github.com/MeteoraAg/damm-v2-sdk (`src/pda.ts`)
- docs.meteora.ag (DBC overview, migration and liquidity)
