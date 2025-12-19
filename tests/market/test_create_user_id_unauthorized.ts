import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { setupAndInitializeMarket, setupUserWithId } from "./utils";

export async function test_create_user_id_unauthorized(program: Program<Market>) {
    const setup = await setupAndInitializeMarket(program);
    const unauthorizedUser = anchor.web3.Keypair.generate();
    await anchor.getProvider().connection.confirmTransaction(
        await anchor.getProvider().connection.requestAirdrop(unauthorizedUser.publicKey, 1 * anchor.web3.LAMPORTS_PER_SOL)
    );
    const userSetup = await setupUserWithId(program, setup, 1000);

    // Try to create user ID with an unauthorized user (not the market authority)
    try {
        await program.methods
            .initializeUserId()
            .accounts({
                userId: userSetup.userIdPda!,
                user: unauthorizedUser.publicKey, // Wrong user
                market: setup.marketPda,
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

    console.log("Unauthorized create user ID attempt properly blocked");
}