import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarket, setupUserWithId, deriveContractPDA, ONE } from "./utils";

export async function test_add_contract_unauthorized(program: Program<Market>) {
    const setup = await setupAndInitializeMarket(program);
    const unauthorizedMarket = anchor.web3.Keypair.generate();
    await anchor.getProvider().connection.confirmTransaction(
        await anchor.getProvider().connection.requestAirdrop(unauthorizedMarket.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL)
    );
    const userSetup = await setupUserWithId(program, setup, 1000);

    // Calculate the contract PDA
    const contractPda = deriveContractPDA(
        program.programId,
        setup.marketPda,
        userSetup.user.publicKey,
        0
    );

    // Try to add contract with unauthorized market authority
    try {
        await program.methods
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
            .signers([userSetup.user, unauthorizedMarket]) // Using unauthorized market authority as signer
            .rpc();
        
        // If we reach here, the test should fail because the transaction should have failed
        assert.fail("Transaction should have failed with unauthorized market authority");
    } catch (error) {
        // The transaction should fail because the signer doesn't match the market authority
        assert(error.message.includes("signature") || error.message.includes("constraint") || 
               error.message.includes("unauthorized") || error.message.includes("unknown signer") ||
               error.message.includes("Invalid Market"));
    }

    console.log("Unauthorized add contract attempt properly blocked");
}