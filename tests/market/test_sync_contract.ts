import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarket, setupUserWithId, deriveContractPDA, ONE, setupAndInitializeMarketWithLiquidity } from "./utils";

export async function test_sync_contract(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program);
    const userSetup = await setupUserWithId(program, setup, 1000);

    const userIdAccount = await program.account.userId.fetch(userSetup.userIdPda);
    const currentId = userIdAccount.nextId.toNumber();

    // Add a contract first
    const contractPda = deriveContractPDA(
        program.programId,
        setup.marketPda,
        userSetup.user.publicKey,
        currentId
    );

    const addContractTx = await program.methods
        .addContract(new anchor.BN(1 * ONE)) // margin
        .accounts({
            contract: contractPda,
            user: userSetup.user.publicKey,
            userId: userSetup.userIdPda!,
            userTokenAccount: userSetup.userTokenAccount,
            market: setup.marketPda,
            marginVault: setup.marginVaultPda,
            collateralVault: setup.collateralVaultPda,
            coinVault: setup.btcVault,
            pcVault: setup.usdVault,
            coinMint: setup.btcMint,
            pcMint: setup.usdMint,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .signers([userSetup.user])
        .rpc();

    console.log("Contract added successfully:", addContractTx);

    // Verify the contract was created
    const contractAccount = await program.account.perpetualContract.fetch(contractPda);
    assert(contractAccount.id.eq(new anchor.BN(0)), "Contract ID should be 0");
    assert(contractAccount.owner.equals(userSetup.user.publicKey), "Contract owner should match user");

    // Now sync the contract
    const syncContractTx = await program.methods
        .syncContract(new anchor.BN(currentId))
        .accounts({
            contract: contractPda,
            user: userSetup.user.publicKey,
            userId: userSetup.userIdPda!,
            market: setup.marketPda,
            marginVault: setup.marginVaultPda,
            collateralVault: setup.collateralVaultPda,
            coinVault: setup.btcVault,
            pcVault: setup.usdVault,
            coinMint: setup.btcMint,
            pcMint: setup.usdMint,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .rpc();

    console.log("Contract synced successfully:", syncContractTx);

    // Verify the contract still exists and is properly synced
    const syncedContractAccount = await program.account.perpetualContract.fetch(contractPda);
    assert(syncedContractAccount.owner.equals(userSetup.user.publicKey), "Contract owner should still match user");
    assert(syncedContractAccount.id.eq(new anchor.BN(currentId)), "Contract ID should still be 0");

    console.log("Sync contract test completed successfully");
}