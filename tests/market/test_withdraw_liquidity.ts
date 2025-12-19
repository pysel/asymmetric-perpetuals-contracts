import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarketWithLiquidity, setupUser, ONE } from "./utils";

export async function test_withdraw_liquidity(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program, 100);
    const userSetup = await setupUser(program, setup, 2000);
    const userTokenVaultBefore = await anchor.getProvider().connection.getTokenAccountBalance(userSetup.userTokenAccount!);

    // First provide liquidity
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
    console.log(userSharesVault.value.amount);

    // Now withdraw liquidity
    const withdrawTx = await program.methods
        .withdrawLiquidity()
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

    console.log("Liquidity withdrawn successfully:", withdrawTx);

    // Verify the user still has some shares remaining
    const userSharesVaultAfter = await anchor.getProvider().connection.getTokenAccountBalance(userSetup.userSharesVaultPda!);
    assert(userSharesVaultAfter.value.amount === "0", "User should have no shares");
    const userTokenVaultAfter = await anchor.getProvider().connection.getTokenAccountBalance(userSetup.userTokenAccount!);
    console.log(userTokenVaultAfter.value.amount, userTokenVaultBefore.value.amount)
    assert(userTokenVaultAfter.value.amount === userTokenVaultBefore.value.amount, "User should have received tokens back")

    console.log("Withdraw liquidity test completed successfully");
}