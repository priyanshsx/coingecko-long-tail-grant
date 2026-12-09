import "server-only";
import { ACTIONS_CORS_HEADERS, BLOCKCHAIN_IDS } from "@solana/actions";

// Headers on every Action response (spec 08)
export const ACTION_HEADERS = {
  ...ACTIONS_CORS_HEADERS,
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": BLOCKCHAIN_IDS.mainnet,
};
