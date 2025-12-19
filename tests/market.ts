import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../target/types/market";
import { assert } from "chai";

// Import test functions
import { test_initialization } from "./market/test_initialization";
import { test_add_contract } from "./market/test_add_contract";
import { test_add_contract_unauthorized } from "./market/test_add_contract_unauthorized";
import { test_close_contract } from "./market/test_close_contract";
import { test_close_contract_unauthorized } from "./market/test_close_contract_unauthorized";
import { test_sync_contract } from "./market/test_sync_contract";
import { test_provide_liquidity } from "./market/test_provide_liquidity";
import { test_provide_liquidity_unauthorized } from "./market/test_provide_liquidity_unauthorized";
import { test_withdraw_liquidity } from "./market/test_withdraw_liquidity";
import { test_withdraw_liquidity_unauthorized } from "./market/test_withdraw_liquidity_unauthorized";
import { test_create_user_id } from "./market/test_create_user_id";
import { test_create_user_id_unauthorized } from "./market/test_create_user_id_unauthorized";

export const MARKET_SEED = "fluid_perpetual_market";

export const SHARES_VAULT_SEED = "shares_vault"; // since longs don't hold per-user contracts, we have to track longs' ownership via shares mechanism
export const SHARES_MINT_SEED = "shares_mint"; // since longs don't hold per-user contracts, we have to track longs' ownership via shares mechanism

export const COLLATERAL_VAULT_SEED = "collateral_vault";
export const MARGIN_VAULT_SEED = "margin_vault";

describe("market", () => {
  // Configure the client to use the local cluster.
  anchor.setProvider(anchor.AnchorProvider.env());

  const program = anchor.workspace.market as Program<Market>;

  it("Initialization", async () => test_initialization(program));
  it("Add Contract - Multiple Contracts", async () => test_add_contract(program));
  it("Add Contract - Access Control", async () => test_add_contract_unauthorized(program));
  it("Close Contract - Selective Removal", async () => test_close_contract(program));
  it("Close Contract - Access Control", async () => test_close_contract_unauthorized(program));
  it("Sync Contract - Multiple Price Scenarios", async () => test_sync_contract(program));
  it("Provide Liquidity - Multiple Scenarios", async () => test_provide_liquidity(program));
  it("Provide Liquidity - Access Control", async () => test_provide_liquidity_unauthorized(program));
  it("Withdraw Liquidity - Multiple Scenarios", async () => test_withdraw_liquidity(program));
  it("Withdraw Liquidity - Access Control", async () => test_withdraw_liquidity_unauthorized(program));
  it("Create User ID - Multiple Users", async () => test_create_user_id(program));
  it("Create User ID - Access Control", async () => test_create_user_id_unauthorized(program));
});

