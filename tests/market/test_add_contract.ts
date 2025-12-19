import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarket, setupMultipleUsersWithId, deriveContractPDA, ONE, setupAndInitializeMarketWithLiquidity } from "./utils";

export async function test_add_contract(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program);
    
    // Table-driven test data for contracts
    const contractTestData = [
        {
            name: "Contract 1 - Small Margin",
            margin: new anchor.BN(1 * ONE) // 1 * 10^6
        },
        {
            name: "Contract 2 - Medium Margin", 
            margin: new anchor.BN(5 * ONE) // 5 * 10^6
        },
        {
            name: "Contract 3 - Large Margin",
            margin: new anchor.BN(10 * ONE) // 10 * 10^6
        },
        {
            name: "Contract 4 - High Margin",
            margin: new anchor.BN(2.5 * ONE) // 2.5 * 10^6
        }
    ];

    // Create users for each contract
    const users = await setupMultipleUsersWithId(program, setup, contractTestData.length, 1000);

    // Add each contract and verify state
    for (let i = 0; i < contractTestData.length; i++) {
        const contractData = contractTestData[i];
        const user = users[i];
        
        console.log(`Adding ${contractData.name}...`);
        
        // Get the current next_id from the user's UserId account
        const userIdAccount = await program.account.userId.fetch(user.userIdPda);
        const currentId = userIdAccount.nextId.toNumber();
        
        // Calculate the contract PDA using the actual next_id
        const contractPda = deriveContractPDA(
            program.programId,
            setup.marketPda,
            user.user.publicKey,
            currentId
        );
        
        const tx = await program.methods
            .addContract(contractData.margin)
            .accounts({
                contract: contractPda,
                user: user.user.publicKey,
                userId: user.userIdPda,
                userTokenAccount: user.userTokenAccount,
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
            .signers([user.user])
            .rpc();
        
        console.log(`Transaction signature: ${tx}`);

        // Verify the contract account
        const contractAccount = await program.account.perpetualContract.fetch(contractPda);
        assert(contractAccount.id.eq(new anchor.BN(currentId)), 
            `Contract ID should be ${currentId}`);
        assert(contractAccount.owner.equals(user.user.publicKey), 
            `Contract owner should be ${user.user.publicKey.toString()}`);
        assert(contractAccount.margin.eq(contractData.margin), 
            `Contract margin should be ${contractData.margin.toString()}`);
        
        // Verify the userId account has the correct next_id
        const userId = await program.account.userId.fetch(user.userIdPda);
        const expectedNextId = currentId + 1;
        assert(userId.nextId.eq(new anchor.BN(expectedNextId)), 
            `User ID next_id should be ${expectedNextId} after adding contract ${currentId}`);
        
        console.log(`${contractData.name} added successfully. Contract ID: ${currentId}, Next ID is now: ${userId.nextId.toString()}`);
    }

    console.log(`All contracts added successfully. Total: ${contractTestData.length}`);
}
