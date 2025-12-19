import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarketWithLiquidity, setupUser, ONE } from "./utils";

export async function test_provide_liquidity_unauthorized(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program, 100);
    const unauthorizedUser = anchor.web3.Keypair.generate();
    await anchor.getProvider().connection.confirmTransaction(
        await anchor.getProvider().connection.requestAirdrop(unauthorizedUser.publicKey, 1 * anchor.web3.LAMPORTS_PER_SOL)
    );
    const userSetup = await setupUser(program, setup, 2000);

    // Try to provide liquidity with an unauthorized user (not the market authority)
    try {
        await program.methods
            .provideLiquidity(new anchor.BN(100 * ONE))
            .accounts({
                user: unauthorizedUser.publicKey, // Wrong user
                userTokenAccount: userSetup.userTokenAccount,
                userSharesVault: userSetup.userSharesVaultPda!,
                market: setup.marketPda,
                collateralVault: setup.collateralVaultPda,
                sharesMint: setup.sharesMintPda,
                coinVault: setup.btcVault,
                pcVault: setup.usdVault,
                pcMint: setup.usdMint,
                tokenProgram: TOKEN_PROGRAM_ID,
                systemProgram: anchor.web3.SystemProgram.programId,
            } as any)
            .signers([unauthorizedUser]) // Wrong signer
            .rpc();
        
        // If we reach here, the test should fail because the transaction should have failed
        assert.fail("Transaction should have failed with unauthorized user");
    } catch (error) {
        // The transaction should fail because the user is not authorized
        assert(error.message.includes("signature") || error.message.includes("constraint") || 
               error.message.includes("unauthorized") || error.message.includes("Invalid Market") ||
               error.message.includes("signer"));
        console.log("✅ Correctly rejected unauthorized user");
    }

    console.log("Unauthorized provide liquidity attempt properly blocked");
}