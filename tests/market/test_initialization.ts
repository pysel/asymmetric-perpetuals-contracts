import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { setupAndInitializeMarket } from "./utils";

export async function test_initialization(program: Program<Market>) {
    const setup = await setupAndInitializeMarket(program);

    console.log("Initialize transaction completed");

    const marketAccount = await program.account.market.fetch(setup.marketPda);
    assert(marketAccount.marketAuthority.equals(setup.marketAuthority.publicKey), "Market authority should be set correctly");
    assert(marketAccount.coinVault.equals(setup.btcVault), "Coin vault should be set correctly");
    assert(marketAccount.pcVault.equals(setup.usdVault), "PC vault should be set correctly");
    assert(marketAccount.coinMint.equals(setup.btcMint), "Coin mint should be set correctly");
    assert(marketAccount.pcMint.equals(setup.usdMint), "PC mint should be set correctly");
    assert(marketAccount.offset.eq(new anchor.BN(0)), "Offset should start at 0");
    
    console.log("Market initialized successfully");
}
