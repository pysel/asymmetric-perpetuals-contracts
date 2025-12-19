import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarketWithLiquidity, setupUser, ONE } from "./utils";

export async function test_withdraw_liquidity_unauthorized(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program, 100);
    const unauthorizedUser = anchor.web3.Keypair.generate();
    await anchor.getProvider().connection.confirmTransaction(
        await anchor.getProvider().connection.requestAirdrop(unauthorizedUser.publicKey, 1 * anchor.web3.LAMPORTS_PER_SOL)
    );
    const userSetup = await setupUser(program, setup, 2000);

    // First provide liquidity with the authorized user
    const provideTx = await program.methods
        .provideLiquidity(new anchor.BN(100 * ONE))
        .accounts({
            user: userSetup.user.publicKey,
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
        .signers([userSetup.user])
        .rpc();

    console.log("Liquidity provided successfully:", provideTx);

    // Verify the user received shares
    const userSharesVault = await anchor.getProvider().connection.getTokenAccountBalance(userSetup.userSharesVaultPda!);
    assert(userSharesVault.value.amount !== "0", "User should have received shares");

    // Now try to withdraw liquidity with an unauthorized user
    try {
        await program.methods
            .withdrawLiquidity()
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
        // The transaction should fail because the user doesn't own the shares
        assert(error.message.includes("signature") || error.message.includes("constraint") || 
               error.message.includes("unauthorized") || error.message.includes("owner") ||
               error.message.includes("Invalid Market") || error.message.includes("signer"));
        console.log("✅ Correctly rejected unauthorized user");
    }

    // Verify the user still has all their shares (wasn't withdrawn)
    const userSharesVaultAfter = await anchor.getProvider().connection.getTokenAccountBalance(userSetup.userSharesVaultPda!);
    assert(userSharesVaultAfter.value.amount === userSharesVault.value.amount, "User should still have all their shares");

    console.log("Unauthorized withdraw liquidity attempt properly blocked");
}