import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { setupAndInitializeMarket, setupUser } from "./utils";


export async function test_create_user_id(program: Program<Market>) {
    const setup = await setupAndInitializeMarket(program);

    // Table-driven test data for user ID creation scenarios
    const userTestData = [
        {
            name: "User 1 - First User",
            expectedNextId: 0
        },
        {
            name: "User 2 - Second User", 
            expectedNextId: 0
        },
        {
            name: "User 3 - Third User",
            expectedNextId: 0
        },
        {
            name: "User 4 - Fourth User",
            expectedNextId: 0
        },
        {
            name: "User 5 - Fifth User",
            expectedNextId: 0
        }
    ];

    // Create users for each user ID creation
    const users = await Promise.all(
        userTestData.map(() => setupUser(program, setup, 1000))
    );

    // Test user ID creation for each user
    for (let i = 0; i < userTestData.length; i++) {
        const testData = userTestData[i];
        const user = users[i];
        
        console.log(`Creating user ID: ${testData.name}...`);
        
        const tx = await program.methods
            .initializeUserId()
            .accounts({
                userId: user.userIdPda!,
                user: user.user.publicKey,
                market: setup.marketPda,
                systemProgram: anchor.web3.SystemProgram.programId,
            } as any)
            .signers([user.user])
            .rpc();
        
        console.log(`Transaction signature: ${tx}`);

        // Verify the user ID account was created correctly
        const userIdAccount = await program.account.userId.fetch(user.userIdPda!);
        assert(userIdAccount.nextId.eq(new anchor.BN(testData.expectedNextId)), 
            `User ID next_id should be ${testData.expectedNextId}`);
        
        console.log(`${testData.name} user ID created successfully`);
    }

    console.log(`All user ID creation tests completed successfully`);
}
