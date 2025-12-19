import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarket, setupUserWithId, deriveContractPDA, ONE, setupAndInitializeMarketWithLiquidity } from "./utils";

export async function test_close_contract_unauthorized(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program);
    const unauthorizedUser = anchor.web3.Keypair.generate();
    await anchor.getProvider().connection.confirmTransaction(
        await anchor.getProvider().connection.requestAirdrop(unauthorizedUser.publicKey, 1 * anchor.web3.LAMPORTS_PER_SOL)
    );
    const userSetup = await setupUserWithId(program, setup, 1000);

    // Add a contract first with the authorized user
    const contractPda = deriveContractPDA(
        program.programId,
        setup.marketPda,
        userSetup.user.publicKey,
        0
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

    // Now try to close the contract with an unauthorized user
    try {
        await program.methods
            .closeContract(new anchor.BN(1))
            .accounts({
                contract: contractPda,
                user: unauthorizedUser.publicKey, // Wrong user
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
            .signers([unauthorizedUser]) // Wrong signer
            .rpc();
        
        // If we reach here, the test should fail because the transaction should have failed
        assert.fail("Transaction should have failed with unauthorized user");
    } catch (error) {
        // The transaction should fail because the user doesn't own the contract
        assert(error.message.includes("signature") || error.message.includes("constraint") || 
               error.message.includes("unauthorized") || error.message.includes("owner") ||
               error.message.includes("Invalid Contract"));
        console.log("✅ Correctly rejected unauthorized user");
    }

    // Verify the contract still exists (wasn't closed)
    const contractAccountAfter = await program.account.perpetualContract.fetch(contractPda);
    assert(contractAccountAfter.owner.equals(userSetup.user.publicKey), "Contract should still belong to original user");

    console.log("Unauthorized close contract attempt properly blocked");
}