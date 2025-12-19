import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarket, setupUserWithId, deriveContractPDA, ONE, setupAndInitializeMarketWithLiquidity } from "./utils";

export async function test_close_contract(program: Program<Market>) {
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

    // Now close the contract
    const closeContractTx = await program.methods
        .closeContract(new anchor.BN(currentId))
        .accounts({
            contract: contractPda,
            user: userSetup.user.publicKey,
            userId: userSetup.userIdPda!,
            userTokenAccount: userSetup.userTokenAccount,
            market: setup.marketPda,
            marginVault: setup.marginVaultPda,
            coinVault: setup.btcVault,
            pcVault: setup.usdVault,
            coinMint: setup.btcMint,
            pcMint: setup.usdMint,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .signers([userSetup.user])
        .rpc();

    console.log("Contract closed successfully:", closeContractTx);

    // Verify the contract account was closed (should not exist anymore)
    try {
        await program.account.perpetualContract.fetch(contractPda);
        assert.fail("Contract account should have been closed");
    } catch (error) {
        // Expected - account should not exist
        assert(error.message.includes("Account does not exist") || 
               error.message.includes("Invalid account data") ||
               error.message.includes("not found"));
        console.log("✅ Contract account successfully closed");
    }

    console.log("Close contract test completed successfully");
}